import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { useOnSignOut } from '../hooks/useOnSignOut';
import { useReadStatus } from '../hooks/useReadStatus';
import { createId } from '../utils/id';
import { useSerializedDocField } from '../hooks/useSerializedDocField';
import { logError } from '../utils/reportError';
import { formatLocalDateStr } from '../utils/date';
import { nextReminderDate, sanitizeRepeat } from '../utils/reminders';

const ReminderContext = createContext();

export function useReminders() {
  return useContext(ReminderContext);
}

function normalizeReminders(rawReminders) {
  if (!Array.isArray(rawReminders)) return [];
  const todayStr = formatLocalDateStr();
  return rawReminders.map(({ repeat: rawRepeat, ...r }) => {
    const date = r.date || todayStr;
    const repeat = sanitizeRepeat(rawRepeat, date);
    return {
      ...r,
      text: r.text || '',
      date,
      time: r.time || '09:00',
      completed: !!r.completed,
      // Only a repeating reminder has the field
      ...(repeat && { repeat })
    };
  });
}

export function ReminderProvider({ children }) {
  const { currentUser } = useAuth();
  const [loading, setLoading] = useState(true);
  // Changes are refused until the stored data is read, so that they cannot replace it
  const { status, whenReady, markReady, markFailed } = useReadStatus(currentUser);

  // Every change starts from the latest reminders, shows at once, and is written in order; a failed write rolls back
  const { value: reminders, mutate: commitRemindersUpdate, applyRemote, reset, hasPendingWrites } = useSerializedDocField({
    initialValue: [],
    sanitize: normalizeReminders,
    persist: currentUser
      ? async (nextReminders) => {
          try {
            await setDoc(doc(db, 'users', currentUser.uid), {
              reminders: nextReminders,
              lastUpdated: Date.now(),
              lastUpdatedBy: 'react_reminders_page'
            }, { merge: true });
          } catch (error) {
            logError("Error saving reminders:", error);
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
      if (docSnap.exists() && docSnap.data().reminders) applyRemote(docSnap.data().reminders);
      // Only the server's answer counts: a cached document can be empty or partial
      if (!docSnap.metadata?.fromCache && !hasPendingWrites()) markReady(currentUser.uid);
    };

    async function initialFetch() {
      try {
        receive(await getDoc(userDocRef));
      } catch (error) {
        logError("Error loading reminders initial fetch:", error);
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
      logError("Error in ReminderContext onSnapshot listener:", error);
      if (isMounted) setLoading(false);
    });

    return () => {
      isMounted = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [currentUser, applyRemote, hasPendingWrites, markReady, markFailed]);

  function saveReminders(newReminders) {
    return commitRemindersUpdate(() => newReminders);
  }

  // repeatType: 'daily' | 'weekly' | 'monthly', or empty for once
  function addReminder(text, date, time, repeatType = '') {
    const today = new Date();
    const defaultDate = date || formatLocalDateStr(today);
    const defaultTime = time || '09:00';

    const newReminder = {
      id: createId('reminder_'),
      text: text,
      date: defaultDate,
      time: defaultTime,
      completed: false,
      createdAt: Date.now(),
      repeat: { type: repeatType }
    };
    
    return commitRemindersUpdate(prev => [...prev, newReminder]);
  }

  // Leaves the repeat as it is when repeatType is undefined
  function editReminder(reminderId, newText, newDate, newTime, repeatType) {
    return commitRemindersUpdate(prev => prev.map(r => {
      if (r.id !== reminderId) return r;
      const date = newDate || r.date;
      const time = newTime || r.time;
      const moved = date !== r.date || time !== r.time;
      const type = repeatType ?? r.repeat?.type;
      // The day of the month follows a new date, and otherwise stays: the 31st may be on the 28th just now
      const monthDay = date === r.date ? r.repeat?.monthDay : undefined;
      return {
        ...r,
        text: newText,
        date,
        time,
        repeat: { type, monthDay },
        // A new time, or a repeat, makes a done reminder one that is still to come
        completed: r.completed && !moved && !type
      };
    }));
  }

  // Takes the reminder as it was on screen. When it has moved on since, by a double click or in another tab, this
  // occurrence is done already and the next one must not go with it
  function completeReminder({ id, date, time }) {
    return commitRemindersUpdate(prev => prev.map(r => {
      if (r.id !== id || r.date !== date || r.time !== time) return r;
      return r.repeat ? { ...r, date: nextReminderDate(r) } : { ...r, completed: true };
    }));
  }

  function reopenReminder(reminderId) {
    return commitRemindersUpdate(prev => prev.map(r => (r.id === reminderId ? { ...r, completed: false } : r)));
  }

  function deleteReminder(reminderId) {
    return commitRemindersUpdate(prev => prev.filter(r => r.id !== reminderId));
  }

  // One object until the data changes, so consumers are not redrawn for nothing. The functions captured here
  // read only refs, setters and the listed values
  /* eslint-disable react-hooks/exhaustive-deps -- the functions change only with the listed values */
  const value = useMemo(() => ({
      status,
      reminders,
      loading,
      addReminder: (...args) => whenReady(() => addReminder(...args)),
      editReminder: (...args) => whenReady(() => editReminder(...args)),
      completeReminder: (...args) => whenReady(() => completeReminder(...args)),
      reopenReminder: (...args) => whenReady(() => reopenReminder(...args)),
      deleteReminder: (...args) => whenReady(() => deleteReminder(...args)),
      saveReminders: (...args) => whenReady(() => saveReminders(...args))
  }), [currentUser, status, reminders, loading]);
  /* eslint-enable react-hooks/exhaustive-deps */

  return (
    <ReminderContext.Provider value={value}>
      {children}
    </ReminderContext.Provider>
  );
}
