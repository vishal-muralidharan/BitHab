import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { useOnSignOut } from '../hooks/useOnSignOut';
import { useReadStatus } from '../hooks/useReadStatus';
import { useSerializedDocField } from '../hooks/useSerializedDocField';
import { createId } from '../utils/id';
import { logError } from '../utils/reportError';

const ListContext = createContext();

export function useLists() {
  return useContext(ListContext);
}

function sanitizeLists(rawLists) {
  if (!Array.isArray(rawLists)) return [];
  return rawLists
    .filter(list => list && typeof list === 'object')
    .map(list => ({
      id: list.id || createId('list-'),
      title: list.title || 'Untitled List',
      type: list.type || 'checklist',
      createdAt: typeof list.createdAt === 'number' ? list.createdAt : Date.now(),
      items: Array.isArray(list.items)
        ? list.items
            .filter(item => item && typeof item === 'object')
            .map(item => ({
              id: item.id || createId('item-'),
              text: typeof item.text === 'string' ? item.text : String(item.text ?? ''),
              completed: Boolean(item.completed)
            }))
        : []
    }));
}

export function ListProvider({ children }) {
  const { currentUser } = useAuth();
  const [loading, setLoading] = useState(true);
  // Changes are refused until the stored data is read, so that they cannot replace it
  const { status, whenReady, markReady, markFailed } = useReadStatus(currentUser);

  // Writes are serialized and roll back on failure inside the hook; null while nobody is signed in
  const { value: lists, mutate: commitListsUpdate, applyRemote, reset, getValue, hasPendingWrites } = useSerializedDocField({
    initialValue: [],
    sanitize: sanitizeLists,
    persist: currentUser
      ? async (nextLists) => {
          try {
            await setDoc(doc(db, 'users', currentUser.uid), {
              lists: nextLists,
              lastUpdated: Date.now()
            }, { merge: true });
          } catch (error) {
            logError('Error saving lists:', error);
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
      if (docSnap.exists() && docSnap.data().lists) applyRemote(docSnap.data().lists);
      // Only the server's answer counts: a cached document can be empty or partial
      if (!docSnap.metadata?.fromCache && !hasPendingWrites()) markReady(currentUser.uid);
    };

    async function initialFetch() {
      try {
        receive(await getDoc(userDocRef));
      } catch (error) {
        logError('Error loading lists initial fetch:', error);
        if (isMounted) markFailed(currentUser.uid);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();

    const unsubscribe = onSnapshot(userDocRef, (docSnap) => {
      receive(docSnap);
      if (isMounted) setLoading(false);
    }, (error) => {
      logError('Error in ListContext onSnapshot listener:', error);
      if (isMounted) setLoading(false);
    });

    return () => {
      isMounted = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [currentUser, applyRemote, hasPendingWrites, markReady, markFailed]);

  function saveLists(newLists) {
    return commitListsUpdate(() => newLists);
  }

  function addList(title, type = 'checklist') {
    const newList = {
      id: createId('list-'),
      title,
      type: type || 'checklist',
      items: [],
      createdAt: Date.now()
    };

    return commitListsUpdate(prev => [...prev, newList]);
  }

  function updateList(id, updatedData) {
    return commitListsUpdate(prev =>
      prev.map(list => (list.id === id ? { ...list, ...updatedData } : list))
    );
  }

  function deleteList(id) {
    return commitListsUpdate(prev => prev.filter(list => list.id !== id));
  }

  function addListItem(listId, text) {
    const listExists = getValue().some(l => l.id === listId);
    if (!listExists) return Promise.reject(new Error('List not found'));

    const newItem = {
      id: createId('item-'),
      text,
      completed: false
    };

    return commitListsUpdate(prev =>
      prev.map(l => (l.id === listId ? { ...l, items: [...l.items, newItem] } : l))
    );
  }

  function updateListItem(listId, itemId, updates) {
    const listExists = getValue().some(l => l.id === listId);
    if (!listExists) return Promise.reject(new Error('List not found'));

    return commitListsUpdate(prev =>
      prev.map(l => {
        if (l.id !== listId) return l;
        return {
          ...l,
          items: l.items.map(item => (item.id === itemId ? { ...item, ...updates } : item))
        };
      })
    );
  }

  function toggleListItem(listId, itemId) {
    const listExists = getValue().some(l => l.id === listId);
    if (!listExists) return Promise.reject(new Error('List not found'));

    return commitListsUpdate(prev =>
      prev.map(l => {
        if (l.id !== listId) return l;
        return {
          ...l,
          items: l.items.map(item =>
            item.id === itemId ? { ...item, completed: !item.completed } : item
          )
        };
      })
    );
  }

  function deleteListItem(listId, itemId) {
    const listExists = getValue().some(l => l.id === listId);
    if (!listExists) return Promise.reject(new Error('List not found'));

    return commitListsUpdate(prev =>
      prev.map(l => {
        if (l.id !== listId) return l;
        return {
          ...l,
          items: l.items.filter(item => item.id !== itemId)
        };
      })
    );
  }

  // One object until the data changes, so consumers are not redrawn for nothing. The functions captured here
  // read only refs, setters and the listed values
  /* eslint-disable react-hooks/exhaustive-deps -- the functions change only with the listed values */
  const value = useMemo(() => ({
      status,
      lists,
      loading,
      addList: (...args) => whenReady(() => addList(...args)),
      updateList: (...args) => whenReady(() => updateList(...args)),
      deleteList: (...args) => whenReady(() => deleteList(...args)),
      addListItem: (...args) => whenReady(() => addListItem(...args)),
      updateListItem: (...args) => whenReady(() => updateListItem(...args)),
      toggleListItem: (...args) => whenReady(() => toggleListItem(...args)),
      deleteListItem: (...args) => whenReady(() => deleteListItem(...args)),
      saveLists: (...args) => whenReady(() => saveLists(...args))
  }), [currentUser, status, lists, loading]);
  /* eslint-enable react-hooks/exhaustive-deps */

  return (
    <ListContext.Provider value={value}>
      {children}
    </ListContext.Provider>
  );
}
