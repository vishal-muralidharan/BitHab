import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { useOnSignOut } from '../hooks/useOnSignOut';
import { assertWithinLimit } from '../utils/docSize';
import { useSerializedDocField } from '../hooks/useSerializedDocField';

const ActivityContext = createContext();

export function useActivities() {
  return useContext(ActivityContext);
}

export function ActivityProvider({ children }) {
  const { currentUser } = useAuth();
  const [loading, setLoading] = useState(true);

  // Writes one field of the user document; the size guard measures this one payload
  const writeField = async (field, nextValue, errorLabel) => {
    try {
      const payload = {
        [field]: nextValue,
        lastUpdated: Date.now()
      };
      assertWithinLimit(payload);
      await setDoc(doc(db, 'users', currentUser.uid), payload, { merge: true });
    } catch (error) {
      console.error(errorLabel, error);
      throw error;
    }
  };

  // Every change starts from the latest value, shows at once, and is written in order; a failed write rolls back
  const { value: activities, mutate: commitActivitiesUpdate, applyRemote: applyRemoteActivities, reset: resetActivities } = useSerializedDocField({
    initialValue: [],
    sanitize: (raw) => (Array.isArray(raw) ? raw : []),
    persist: currentUser ? (next) => writeField('activities', next, "Error saving activities:") : null
  });
  const { value: focusLogs, mutate: commitFocusLogsUpdate, applyRemote: applyRemoteFocusLogs, reset: resetFocusLogs } = useSerializedDocField({
    initialValue: [],
    sanitize: (raw) => (Array.isArray(raw) ? raw : []),
    persist: currentUser ? (next) => writeField('focusLogs', next, "Error saving focus log:") : null
  });

  // Load activities from Firebase with real-time onSnapshot listener
  // Nobody signed in: clear the state while rendering, not in an effect.
  useOnSignOut(currentUser, () => {
    resetActivities();
    resetFocusLogs();
    setLoading(false);
  });

  useEffect(() => {
    if (!currentUser) return;

    const userDocRef = doc(db, 'users', currentUser.uid);
    let isMounted = true;

    // Initial fetch via getDoc
    async function initialFetch() {
      try {
        const docSnap = await getDoc(userDocRef);
        if (isMounted && docSnap && docSnap.exists()) {
          const data = docSnap.data();
          if (data.activities) applyRemoteActivities(data.activities);
          if (data.focusLogs) applyRemoteFocusLogs(data.focusLogs);
        }
      } catch (error) {
        console.error("Error loading activities initial fetch:", error);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();

    // Real-time onSnapshot subscription
    const unsubscribe = onSnapshot(userDocRef, (docSnap) => {
      if (isMounted && docSnap && docSnap.exists()) {
        const data = docSnap.data();
        if (data.activities) applyRemoteActivities(data.activities);
        if (data.focusLogs) applyRemoteFocusLogs(data.focusLogs);
      }
      if (isMounted) setLoading(false);
    }, (error) => {
      console.error("Error in ActivityContext onSnapshot listener:", error);
      if (isMounted) setLoading(false);
    });

    return () => {
      isMounted = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [currentUser, applyRemoteActivities, applyRemoteFocusLogs]);

  // Save activities to Firebase
  function saveActivities(newActivities) {
    return commitActivitiesUpdate(() => newActivities);
  }

  // Save focus logs to Firebase
  function logFocusSession(activityId, durationInSeconds) {
    if (!currentUser) return Promise.resolve();
    
    const newLog = {
      id: `focus-${Date.now()}`,
      activityId,
      duration: durationInSeconds,
      timestamp: Date.now()
    };
    
    return commitFocusLogsUpdate(prev => [...prev, newLog]);
  }

  function addActivity(name) {
    const newActivity = {
      id: 'activity-' + Date.now(),
      name: name,
      subActivities: [],
      createdAt: Date.now()
    };
    
    return commitActivitiesUpdate(prev => [...prev, newActivity]);
  }

  function editActivity(activityId, newName) {
    return commitActivitiesUpdate(prev => prev.map(a => 
      a.id === activityId ? { ...a, name: newName } : a
    ));
  }

  function deleteActivity(activityId) {
    return commitActivitiesUpdate(prev => prev.filter(a => a.id !== activityId));
  }

  function addSubActivity(activityId, name, color = '#3B82F6') {
    const newSub = {
      id: `sub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name,
      color: color || '#3B82F6'
    };
    return commitActivitiesUpdate(prev => prev.map(a => {
      if (a.id === activityId) {
        return {
          ...a,
          subActivities: [...(a.subActivities || []), newSub]
        };
      }
      return a;
    }));
  }

  function editSubActivity(activityId, subId, newName, newColor) {
    return commitActivitiesUpdate(prev => prev.map(a => {
      if (a.id === activityId) {
        return {
          ...a,
          subActivities: (a.subActivities || []).map(sub => 
            sub.id === subId ? { ...sub, name: newName, color: newColor || sub.color } : sub
          )
        };
      }
      return a;
    }));
  }

  function deleteSubActivity(activityId, subId) {
    return commitActivitiesUpdate(prev => prev.map(a => {
      if (a.id === activityId) {
        return {
          ...a,
          subActivities: (a.subActivities || []).filter(sub => sub.id !== subId)
        };
      }
      return a;
    }));
  }

  const value = {
    activities,
    focusLogs,
    loading,
    addActivity,
    editActivity,
    deleteActivity,
    addSubActivity,
    editSubActivity,
    deleteSubActivity,
    saveActivities,
    logFocusSession
  };

  return (
    <ActivityContext.Provider value={value}>
      {children}
    </ActivityContext.Provider>
  );
}
