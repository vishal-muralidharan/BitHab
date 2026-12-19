import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { useOnSignOut } from '../hooks/useOnSignOut';
import { useSerializedDocField } from '../hooks/useSerializedDocField';

const ListContext = createContext();

export function useLists() {
  return useContext(ListContext);
}

function createUniqueId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeLists(rawLists) {
  if (!Array.isArray(rawLists)) return [];
  return rawLists
    .filter(list => list && typeof list === 'object')
    .map(list => ({
      id: list.id || createUniqueId('list'),
      title: list.title || 'Untitled List',
      type: list.type || 'checklist',
      createdAt: typeof list.createdAt === 'number' ? list.createdAt : Date.now(),
      items: Array.isArray(list.items)
        ? list.items
            .filter(item => item && typeof item === 'object')
            .map(item => ({
              id: item.id || createUniqueId('item'),
              text: typeof item.text === 'string' ? item.text : String(item.text ?? ''),
              completed: Boolean(item.completed)
            }))
        : []
    }));
}

export function ListProvider({ children }) {
  const { currentUser } = useAuth();
  const [loading, setLoading] = useState(true);

  // Writes are serialized and roll back on failure inside the hook; null while nobody is signed in
  const { value: lists, mutate: commitListsUpdate, applyRemote, reset, getValue } = useSerializedDocField({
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
            console.error('Error saving lists:', error);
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

    async function initialFetch() {
      try {
        const docSnap = await getDoc(userDocRef);
        if (isMounted && docSnap && docSnap.exists() && docSnap.data().lists) {
          applyRemote(docSnap.data().lists);
        }
      } catch (error) {
        console.error('Error loading lists initial fetch:', error);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();

    const unsubscribe = onSnapshot(userDocRef, (docSnap) => {
      if (isMounted && docSnap && docSnap.exists() && docSnap.data().lists) {
        applyRemote(docSnap.data().lists);
      }
      if (isMounted) setLoading(false);
    }, (error) => {
      console.error('Error in ListContext onSnapshot listener:', error);
      if (isMounted) setLoading(false);
    });

    return () => {
      isMounted = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [currentUser, applyRemote]);

  function saveLists(newLists) {
    return commitListsUpdate(() => newLists);
  }

  function addList(title, type = 'checklist') {
    const newList = {
      id: createUniqueId('list'),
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
      id: createUniqueId('item'),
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

  const value = {
    lists,
    loading,
    addList,
    updateList,
    deleteList,
    addListItem,
    updateListItem,
    toggleListItem,
    deleteListItem,
    saveLists
  };

  return (
    <ListContext.Provider value={value}>
      {children}
    </ListContext.Provider>
  );
}
