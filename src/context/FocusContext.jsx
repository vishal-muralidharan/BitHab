import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { doc, getDoc, setDoc, onSnapshot, collection, addDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { useOnSignOut } from '../hooks/useOnSignOut';
import { useSerializedDocField } from '../hooks/useSerializedDocField';
import { logError } from '../utils/reportError';
import { formatLocalDateStr } from '../utils/date';

const FocusContext = createContext();

export function useFocus() {
  return useContext(FocusContext);
}

const EMPTY_FOCUS = { subjects: [], tasks: [], completedTasks: {}, targetDuration: null };

function sanitizeFocus(raw) {
  const data = raw && typeof raw === 'object' ? raw : {};
  const done = data.completedTasks;
  return {
    subjects: Array.isArray(data.subjects) ? data.subjects : [],
    tasks: Array.isArray(data.tasks) ? data.tasks : [],
    completedTasks: done && typeof done === 'object' && !Array.isArray(done) ? done : {},
    targetDuration: Number.isFinite(data.targetDuration) && data.targetDuration > 0 ? data.targetDuration : null
  };
}

// The picked subject, or the first one when none is picked or the picked one was deleted (maybe on another device)
function subjectFor(subjects, selectedSubject) {
  return subjects.includes(selectedSubject) ? selectedSubject : subjects[0] || null;
}

async function writeFocus(uid, { subjects, tasks, completedTasks, targetDuration }) {
  const focusData = { subjects, tasks, completedTasks, lastUpdated: Date.now() };
  // Never write undefined to Firestore
  if (targetDuration !== null) focusData.targetDuration = targetDuration;
  try {
    // mergeFields replaces the whole focusData map, so a deleted task's key does not survive in Firestore
    await setDoc(doc(db, 'users', uid), { focusData }, { mergeFields: ['focusData'] });
  } catch (error) {
    logError('Failed to save focus data', error);
    throw error;
  }
}

export function FocusProvider({ children }) {
  const { currentUser } = useAuth();
  // 'loading' | 'ready' | 'error': a failed read must not look like an empty list
  const [status, setStatus] = useState('loading');
  // Bumped by retry() to read the data again
  const [reloadKey, setReloadKey] = useState(0);
  // The subject picked for the next session; it is not stored
  const [selectedSubject, setSelectedSubject] = useState('');

  const { value, mutate, applyRemote, reset, getValue } = useSerializedDocField({
    initialValue: EMPTY_FOCUS,
    sanitize: sanitizeFocus,
    // Before a successful read the lists here are empty, and writing them would replace the stored ones
    persist: currentUser && status === 'ready' ? (next) => writeFocus(currentUser.uid, next) : null
  });

  // Nobody signed in: clear the state while rendering, not in an effect.
  useOnSignOut(currentUser, () => {
    reset();
    setStatus('loading');
    setSelectedSubject('');
  });

  useEffect(() => {
    if (!currentUser) return undefined;

    const userDocRef = doc(db, 'users', currentUser.uid);
    let isMounted = true;
    const apply = (snap) => {
      const focusData = snap && snap.exists() ? snap.data().focusData : null;
      if (focusData) applyRemote(focusData);
    };

    async function initialFetch() {
      try {
        const snap = await getDoc(userDocRef);
        if (!isMounted) return;
        apply(snap);
        setStatus('ready');
      } catch (error) {
        logError('Failed to load focus data', error);
        if (isMounted) setStatus('error');
      }
    }
    initialFetch();

    const unsubscribe = onSnapshot(userDocRef, (snap) => {
      if (isMounted) apply(snap);
    }, (error) => {
      logError('Error in FocusContext onSnapshot listener:', error);
    });

    return () => {
      isMounted = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [currentUser, reloadKey, applyRemote]);

  function retry() {
    setStatus('loading');
    setReloadKey(key => key + 1);
  }

  // updater gets the current data and returns only the fields it changes
  function saveLists(updater) {
    // The first read would overwrite a change made now, and it would never be saved
    if (status === 'loading') return Promise.reject(new Error('Focus data is still loading'));
    return mutate(prev => ({ ...prev, ...updater(prev) }));
  }

  function saveTargetDuration(targetDuration) {
    if (!currentUser) return Promise.resolve();
    if (status === 'ready') return mutate(prev => ({ ...prev, targetDuration }));
    // The lists are not loaded: write this one field and leave the rest of the map alone
    return setDoc(doc(db, 'users', currentUser.uid), { focusData: { targetDuration } }, { merge: true });
  }

  const getSessionSubject = useCallback(
    () => subjectFor(getValue().subjects, selectedSubject),
    [getValue, selectedSubject]
  );

  // Writes one session document. Throws when the write fails, so the page can keep it for a retry.
  // A retry passes the subject the session had when it ended.
  const recordSession = useCallback(async ({ durationMs, endedAtMs, targetMinutes, subject = getSessionSubject() }) => {
    if (!currentUser) return;
    const { tasks, completedTasks } = getValue();
    const endedAt = new Date(endedAtMs);
    const incomplete = tasks.filter(task => !completedTasks[task]);

    await addDoc(collection(db, 'users', currentUser.uid, 'focusSessions'), {
      userId: currentUser.uid,
      startTime: new Date(endedAtMs - durationMs).toISOString(),
      endTime: endedAt.toISOString(),
      duration: Math.max(1, Math.round(durationMs / 60000)),
      subject,
      goalId: incomplete[0] || tasks[0] || null,
      deep: true,
      targetDuration: targetMinutes || 25,
      completed: durationMs >= targetMinutes * 60 * 1000,
      date: formatLocalDateStr(endedAt),
      createdAt: new Date().toISOString()
    });
  }, [currentUser, getValue, getSessionSubject]);

  const contextValue = {
    ...value,
    status,
    retry,
    selectedSubject,
    setSelectedSubject,
    sessionSubject: subjectFor(value.subjects, selectedSubject),
    getSessionSubject,
    saveLists,
    saveTargetDuration,
    recordSession
  };

  return (
    <FocusContext.Provider value={contextValue}>
      {children}
    </FocusContext.Provider>
  );
}
