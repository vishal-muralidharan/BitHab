import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { useOnSignOut } from '../hooks/useOnSignOut';
import { useReadStatus } from '../hooks/useReadStatus';
import { createId } from '../utils/id';
import { useSerializedDocField } from '../hooks/useSerializedDocField';
import { logError } from '../utils/reportError';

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
  // Changes are refused until the stored data is read, so that they cannot replace it
  const { status, whenReady, markReady, markFailed } = useReadStatus(currentUser);

  // Every change starts from the latest goals, shows at once, and is written in order; a failed write rolls back
  const { value: goals, mutate: commitGoalsUpdate, applyRemote, reset, hasPendingWrites } = useSerializedDocField({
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
            logError("Error saving goals:", error);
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

    const receive = (docSnap) => {
      if (!isMounted || !docSnap) return;
      if (docSnap.exists() && docSnap.data().goals) applyRemote(docSnap.data().goals);
      // Only the server's answer counts: a cached document can be empty or partial
      if (!docSnap.metadata?.fromCache && !hasPendingWrites()) markReady(currentUser.uid);
    };

    async function initialFetch() {
      try {
        receive(await getDoc(userDocRef));
      } catch (error) {
        logError("Error loading goals initial fetch:", error);
        if (isMounted) markFailed(currentUser.uid);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();

    // Real-time onSnapshot subscription for live updates without re-login
    const unsubscribe = onSnapshot(userDocRef, (docSnap) => {
      receive(docSnap);
      if (isMounted) setLoading(false);
    }, (error) => {
      logError("Error in GoalContext onSnapshot listener:", error);
      if (isMounted) setLoading(false);
    });

    return () => {
      isMounted = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [currentUser, applyRemote, hasPendingWrites, markReady, markFailed]);

  function saveGoals(newGoals) {
    return commitGoalsUpdate(() => newGoals);
  }

  function addGoal(name) {
    const newGoal = {
      id: createId('goal_'),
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

  // Without a targetDate the date stays as it is; an empty one removes it
  function editGoal(goalId, newName, subgoals = null, targetDate) {
    return commitGoalsUpdate(prev => prev.map(g => {
      if (g.id === goalId) {
        const { targetDate: storedDate, ...rest } = g;
        const nextDate = targetDate === undefined ? storedDate : targetDate;
        return {
          ...rest,
          ...(nextDate ? { targetDate: nextDate } : {}),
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
      id: createId('sub_'),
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

  // One object until the data changes, so consumers are not redrawn for nothing. The functions captured here
  // read only refs, setters and the listed values
  /* eslint-disable react-hooks/exhaustive-deps -- the functions change only with the listed values */
  const value = useMemo(() => ({
      status,
      goals,
      loading,
      addGoal: (...args) => whenReady(() => addGoal(...args)),
      toggleGoal: (...args) => whenReady(() => toggleGoal(...args)),
      editGoal: (...args) => whenReady(() => editGoal(...args)),
      deleteGoal: (...args) => whenReady(() => deleteGoal(...args)),
      addSubgoal: (...args) => whenReady(() => addSubgoal(...args)),
      toggleSubgoal: (...args) => whenReady(() => toggleSubgoal(...args)),
      editSubgoal: (...args) => whenReady(() => editSubgoal(...args)),
      deleteSubgoal: (...args) => whenReady(() => deleteSubgoal(...args)),
      saveGoals: (...args) => whenReady(() => saveGoals(...args))
  }), [currentUser, status, goals, loading]);
  /* eslint-enable react-hooks/exhaustive-deps */

  return (
    <GoalContext.Provider value={value}>
      {children}
    </GoalContext.Provider>
  );
}
