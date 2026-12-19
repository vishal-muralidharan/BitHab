import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { useOnSignOut } from '../hooks/useOnSignOut';
import { useSerializedDocField } from '../hooks/useSerializedDocField';

const GoalContext = createContext();

export function useGoals() {
  return useContext(GoalContext);
}

function normalizeGoals(rawGoals) {
  if (!Array.isArray(rawGoals)) return [];
  return rawGoals.map(g => ({
    ...g,
    name: g.name || g.title || 'Unnamed Goal',
    title: g.title || g.name || 'Unnamed Goal',
    completed: typeof g.completed === 'boolean' 
      ? g.completed 
      : (g.current !== undefined && g.target !== undefined && g.current >= g.target),
    subgoals: Array.isArray(g.subgoals) ? g.subgoals : []
  }));
}

export function GoalProvider({ children }) {
  const { currentUser } = useAuth();
  const [loading, setLoading] = useState(true);

  // Every change starts from the latest goals, shows at once, and is written in order; a failed write rolls back
  const { value: goals, mutate: commitGoalsUpdate, applyRemote, reset } = useSerializedDocField({
    initialValue: [],
    sanitize: normalizeGoals,
    persist: currentUser
      ? async (nextGoals) => {
          try {
            await setDoc(doc(db, 'users', currentUser.uid), {
              goals: nextGoals,
              lastUpdated: Date.now(),
              lastUpdatedBy: 'react_goals_page'
            }, { merge: true });
          } catch (error) {
            console.error("Error saving goals:", error);
            throw error;
          }
        }
      : null
  });

  // Nobody signed in: clear the state while rendering, not in an effect.
  useOnSignOut(currentUser, () => {
    reset();
    setLoading(false);
  });

  useEffect(() => {
    if (!currentUser) return;

    const userDocRef = doc(db, 'users', currentUser.uid);
    let isMounted = true;

    // Initial fetch via getDoc (supports tests and immediate cache hits)
    async function initialFetch() {
      try {
        const docSnap = await getDoc(userDocRef);
        if (isMounted && docSnap && docSnap.exists() && docSnap.data().goals) {
          applyRemote(docSnap.data().goals);
        }
      } catch (error) {
        console.error("Error loading goals initial fetch:", error);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();

    // Real-time onSnapshot subscription for live updates without re-login
    const unsubscribe = onSnapshot(userDocRef, (docSnap) => {
      if (isMounted && docSnap && docSnap.exists() && docSnap.data().goals) {
        applyRemote(docSnap.data().goals);
      }
      if (isMounted) setLoading(false);
    }, (error) => {
      console.error("Error in GoalContext onSnapshot listener:", error);
      if (isMounted) setLoading(false);
    });

    return () => {
      isMounted = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [currentUser, applyRemote]);

  function saveGoals(newGoals) {
    return commitGoalsUpdate(() => newGoals);
  }

  function addGoal(name) {
    const newGoal = {
      id: 'goal_' + Date.now(),
      name: name,
      title: name,
      completed: false,
      subgoals: [],
      createdAt: Date.now()
    };
    
    return commitGoalsUpdate(prev => [...prev, newGoal]);
  }

  function toggleGoal(goalId) {
    return commitGoalsUpdate(prev => prev.map(g => {
      if (g.id === goalId) {
        return { ...g, completed: !g.completed };
      }
      return g;
    }));
  }

  function editGoal(goalId, newName, subgoals = null) {
    return commitGoalsUpdate(prev => prev.map(g => {
      if (g.id === goalId) {
        return {
          ...g,
          name: newName,
          title: newName,
          subgoals: subgoals !== null ? subgoals : g.subgoals
        };
      }
      return g;
    }));
  }

  function deleteGoal(goalId) {
    return commitGoalsUpdate(prev => prev.filter(g => g.id !== goalId));
  }

  function addSubgoal(goalId, subgoalName) {
    const newSub = {
      id: `sub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: subgoalName,
      completed: false,
      createdAt: Date.now()
    };
    return commitGoalsUpdate(prev => prev.map(g => {
      if (g.id === goalId) {
        return {
          ...g,
          subgoals: [...(g.subgoals || []), newSub]
        };
      }
      return g;
    }));
  }

  function toggleSubgoal(goalId, subgoalId) {
    return commitGoalsUpdate(prev => prev.map(g => {
      if (g.id === goalId) {
        const updatedSubs = (g.subgoals || []).map(sg => {
          if (sg.id === subgoalId) {
            return { ...sg, completed: !sg.completed };
          }
          return sg;
        });
        return { ...g, subgoals: updatedSubs };
      }
      return g;
    }));
  }

  function editSubgoal(goalId, subgoalId, newName) {
    return commitGoalsUpdate(prev => prev.map(g => {
      if (g.id === goalId) {
        const updatedSubs = (g.subgoals || []).map(sg => {
          if (sg.id === subgoalId) {
            return { ...sg, name: newName };
          }
          return sg;
        });
        return { ...g, subgoals: updatedSubs };
      }
      return g;
    }));
  }

  function deleteSubgoal(goalId, subgoalId) {
    return commitGoalsUpdate(prev => prev.map(g => {
      if (g.id === goalId) {
        const updatedSubs = (g.subgoals || []).filter(sg => sg.id !== subgoalId);
        return { ...g, subgoals: updatedSubs };
      }
      return g;
    }));
  }

  const value = {
    goals,
    loading,
    addGoal,
    toggleGoal,
    editGoal,
    deleteGoal,
    addSubgoal,
    toggleSubgoal,
    editSubgoal,
    deleteSubgoal,
    saveGoals
  };

  return (
    <GoalContext.Provider value={value}>
      {children}
    </GoalContext.Provider>
  );
}
