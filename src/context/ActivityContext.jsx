import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { doc, getDoc, setDoc, onSnapshot } from '../api/documents';
import { db } from '../config/supabase';
import { useAuth } from './AuthContext';
import { useOnSignOut } from '../hooks/useOnSignOut';
import { useReadStatus } from '../hooks/useReadStatus';
import { createId } from '../utils/id';
import { assertWithinLimit } from '../utils/docSize';
import { useSerializedDocField } from '../hooks/useSerializedDocField';
import { logError } from '../utils/reportError';

const ActivityContext = createContext();

export function useActivities() {
  return useContext(ActivityContext);
}

export function ActivityProvider({ children }) {
  const { currentUser } = useAuth();
  const [loading, setLoading] = useState(true);
  // Changes are refused until the stored data is read, so that they cannot replace it
  const { status, whenReady, markReady, markFailed } = useReadStatus(currentUser);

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
      logError(errorLabel, error);
      throw error;
    }
  };

  // Every change starts from the latest value, shows at once, and is written in order; a failed write rolls back
  const { value: activities, mutate: commitActivitiesUpdate, applyRemote: applyRemoteActivities, reset: resetActivities, hasPendingWrites: activitiesPending } = useSerializedDocField({
    initialValue: [],
    sanitize: (raw) => (Array.isArray(raw) ? raw : []),
    persist: currentUser ? (next) => writeField('activities', next, "Error saving activities:") : null
  });
  // Load activities from the database with real-time onSnapshot listener
  // Nobody signed in: clear the state while rendering, not in an effect.
  useOnSignOut(currentUser, () => {
    resetActivities();
    setLoading(false);
  });

  useEffect(() => {
    if (!currentUser) return;

    const userDocRef = doc(db, 'users', currentUser.uid);
    let isMounted = true;

    const receive = (docSnap) => {
      if (!isMounted || !docSnap) return;
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.activities) applyRemoteActivities(data.activities);
      }
      // Only the server's answer counts: a cached document can be empty or partial
      if (!docSnap.metadata?.fromCache && !activitiesPending()) markReady(currentUser.uid);
    };

    // Initial fetch via getDoc
    async function initialFetch() {
      try {
        receive(await getDoc(userDocRef));
      } catch (error) {
        logError("Error loading activities initial fetch:", error);
        if (isMounted) markFailed(currentUser.uid);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();

    // Real-time onSnapshot subscription
    const unsubscribe = onSnapshot(userDocRef, (docSnap) => {
      receive(docSnap);
      if (isMounted) setLoading(false);
    }, (error) => {
      logError("Error in ActivityContext onSnapshot listener:", error);
      if (isMounted) setLoading(false);
    });

    return () => {
      isMounted = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [currentUser, applyRemoteActivities, activitiesPending, markReady, markFailed]);

  // Save activities to the database
  function saveActivities(newActivities) {
    return commitActivitiesUpdate(() => newActivities);
  }

  function addActivity(name) {
    const newActivity = {
      id: createId('activity-'),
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

  // Hidden from daily use; nothing it holds is removed
  function archiveActivity(activityId) {
    return commitActivitiesUpdate(prev => prev.map(a => (a.id === activityId ? { ...a, archivedAt: Date.now() } : a)));
  }

  function restoreActivity(activityId) {
    return commitActivitiesUpdate(prev => prev.map(a => {
      if (a.id !== activityId) return a;
      const restored = { ...a };
      delete restored.archivedAt;
      return restored;
    }));
  }

  function addSubActivity(activityId, name, color = '#3B82F6') {
    const newSub = {
      id: createId('sub_'),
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

  // One object until the data changes, so consumers are not redrawn for nothing. The functions captured here
  // read only refs, setters and the listed values
  const activeActivities = useMemo(() => activities.filter(a => !a.archivedAt), [activities]);

  /* eslint-disable react-hooks/exhaustive-deps -- the functions change only with the listed values */
  const value = useMemo(() => ({
      status,
      // Every activity, for history. Lists to choose, log or schedule from use activeActivities
      activities,
      activeActivities,
      loading,
      addActivity: (...args) => whenReady(() => addActivity(...args)),
      editActivity: (...args) => whenReady(() => editActivity(...args)),
      deleteActivity: (...args) => whenReady(() => deleteActivity(...args)),
      archiveActivity: (...args) => whenReady(() => archiveActivity(...args)),
      restoreActivity: (...args) => whenReady(() => restoreActivity(...args)),
      addSubActivity: (...args) => whenReady(() => addSubActivity(...args)),
      editSubActivity: (...args) => whenReady(() => editSubActivity(...args)),
      deleteSubActivity: (...args) => whenReady(() => deleteSubActivity(...args)),
      saveActivities: (...args) => whenReady(() => saveActivities(...args))
  }), [currentUser, status, activities, activeActivities, loading]);
  /* eslint-enable react-hooks/exhaustive-deps */

  return (
    <ActivityContext.Provider value={value}>
      {children}
    </ActivityContext.Provider>
  );
}
