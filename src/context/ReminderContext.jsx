import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { useOnSignOut } from '../hooks/useOnSignOut';
import { createId } from '../utils/id';
import { useSerializedDocField } from '../hooks/useSerializedDocField';

const ReminderContext = createContext();

export function useReminders() {
  return useContext(ReminderContext);
}

function normalizeReminders(rawReminders) {
  if (!Array.isArray(rawReminders)) return [];
  const todayStr = new Date().toISOString().split('T')[0];
  return rawReminders.map(r => ({
    ...r,
    text: r.text || '',
    date: r.date || todayStr,
    time: r.time || '09:00',
    completed: !!r.completed
  }));
}

export function ReminderProvider({ children }) {
  const { currentUser } = useAuth();
  const [loading, setLoading] = useState(true);

  // Every change starts from the latest reminders, shows at once, and is written in order; a failed write rolls back
  const { value: reminders, mutate: commitRemindersUpdate, applyRemote, reset } = useSerializedDocField({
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
            console.error("Error saving reminders:", error);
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

    // Initial fetch via getDoc
    async function initialFetch() {
      try {
        const docSnap = await getDoc(userDocRef);
        if (isMounted && docSnap && docSnap.exists() && docSnap.data().reminders) {
          applyRemote(docSnap.data().reminders);
        }
      } catch (error) {
        console.error("Error loading reminders initial fetch:", error);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();

    // Real-time onSnapshot subscription
    const unsubscribe = onSnapshot(userDocRef, (docSnap) => {
      if (isMounted && docSnap && docSnap.exists() && docSnap.data().reminders) {
        applyRemote(docSnap.data().reminders);
      }
      if (isMounted) setLoading(false);
    }, (error) => {
      console.error("Error in ReminderContext onSnapshot listener:", error);
      if (isMounted) setLoading(false);
    });

    return () => {
      isMounted = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [currentUser, applyRemote]);

  function saveReminders(newReminders) {
    return commitRemindersUpdate(() => newReminders);
  }

  function addReminder(text, date, time) {
    const today = new Date();
    const defaultDate = date || today.toISOString().split('T')[0];
    const defaultTime = time || '09:00';

    const newReminder = {
      id: createId('reminder_'),
      text: text,
      date: defaultDate,
      time: defaultTime,
      completed: false,
      createdAt: Date.now()
    };
    
    return commitRemindersUpdate(prev => [...prev, newReminder]);
  }

  function editReminder(reminderId, newText, newDate, newTime) {
    return commitRemindersUpdate(prev => prev.map(r => {
      if (r.id === reminderId) {
        return {
          ...r,
          text: newText,
          date: newDate || r.date,
          time: newTime || r.time
        };
      }
      return r;
    }));
  }

  function toggleCompleted(reminderId) {
    return commitRemindersUpdate(prev => prev.map(r => {
      if (r.id === reminderId) {
        return { ...r, completed: !r.completed };
      }
      return r;
    }));
  }

  function deleteReminder(reminderId) {
    return commitRemindersUpdate(prev => prev.filter(r => r.id !== reminderId));
  }

  const value = {
    reminders,
    loading,
    addReminder,
    editReminder,
    deleteReminder,
    toggleCompleted,
    saveReminders
  };

  return (
    <ReminderContext.Provider value={value}>
      {children}
    </ReminderContext.Provider>
  );
}
