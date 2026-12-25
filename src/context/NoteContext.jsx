import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { doc, getDoc, setDoc, deleteDoc, onSnapshot, collection, getDocs } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { useOnSignOut } from '../hooks/useOnSignOut';
import { useReadStatus } from '../hooks/useReadStatus';
import { createId } from '../utils/id';
import { assertWithinLimit, userMessageFor } from '../utils/docSize';
import { logError } from '../utils/reportError';
import { formatLocalDateStr } from '../utils/date';

const NoteContext = createContext();

export function useNotes() {
  return useContext(NoteContext);
}

function normalizeNote(n) {
  const isDaily = n.type === 'daily' || Boolean(n.date && !n.title) || (/^\d{4}-\d{2}-\d{2}$/.test(n.id) && !n.title);
  const dateStr = n.date || (/^\d{4}-\d{2}-\d{2}$/.test(n.id) ? n.id : (isDaily ? formatLocalDateStr() : null));
  const id = n.id || (dateStr ? `note_${dateStr}` : createId('note_'));
  const content = n.content || n.note || '';
  const title = n.title || (isDaily ? (dateStr || 'Daily Note') : 'Untitled Note');
  const fav = n.favorite !== undefined ? Boolean(n.favorite) : Boolean(n.isFavorite);

  return {
    id,
    type: isDaily ? 'daily' : 'general',
    title,
    date: dateStr,
    content,
    favorite: fav,
    isFavorite: fav,
    createdAt: n.createdAt || Date.now(),
    updatedAt: n.updatedAt || Date.now()
  };
}

// Daily notes are one per date, everything else is its own note
const noteKey = (n) => (n.type === 'daily' && n.date ? `daily_${n.date}` : n.id);

const hasText = (n) => Boolean(n.content && n.content.trim());

// The same text gives the same id, so two devices that keep the same second note make one note, not two
function textId(text) {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${hash.toString(36)}${text.length.toString(36)}`;
}

/**
 * One entry per key. A day can be stored twice: the last entry with text stands for it, so that a blank one never
 * hides it, and any other text is kept as a general note. It is stored that way with the next save.
 */
function collapseDays(list) {
  const groups = new Map();
  list.forEach(n => groups.set(noteKey(n), [...(groups.get(noteKey(n)) || []), n]));

  return Array.from(groups.values()).flatMap(entries => {
    const last = entries[entries.length - 1];
    const winner = entries.findLast(hasText) || last;
    const text = winner.content.trim();
    const isOther = n => n.type === 'daily' && hasText(n) && n.content.trim() !== text;
    const favorite = entries.some(n => n.favorite && !isOther(n));
    const others = new Map(entries.filter(isOther).map(n => [n.content.trim(), {
      ...n,
      id: `day_${n.date}_${textId(n.content.trim())}`,
      type: 'general',
      title: `${n.date} (another note)`,
      date: null
    }]));
    return [{ ...winner, favorite, isFavorite: favorite }, ...others.values()];
  });
}

function extractNotes(rawNotes) {
  if (Array.isArray(rawNotes)) {
    return collapseDays(rawNotes.map(normalizeNote));
  }
  if (typeof rawNotes === 'object' && rawNotes !== null) {
    return Object.entries(rawNotes).map(([dateStr, noteVal]) => {
      const content = typeof noteVal === 'string' ? noteVal : (noteVal?.content || noteVal?.note || '');
      const fav = typeof noteVal === 'object' ? Boolean(noteVal?.favorite || noteVal?.isFavorite) : false;
      return normalizeNote({
        id: `note_${dateStr}`,
        type: 'daily',
        date: dateStr,
        title: dateStr,
        content,
        favorite: fav
      });
    });
  }
  return [];
}

function mergeNotes(primary, secondary) {
  const map = new Map();
  // Insert secondary source first
  if (Array.isArray(secondary)) {
    secondary.forEach(n => {
      if (!n) return;
      const key = noteKey(n);
      map.set(key, n);
    });
  }
  // Overlay primary
  if (Array.isArray(primary)) {
    primary.forEach(n => {
      if (!n) return;
      const key = noteKey(n);
      const existing = map.get(key);
      if (existing) {
        const content = hasText(n) ? n.content : (existing.content || '');
        const favorite = Boolean(n.favorite || existing.favorite);
        map.set(key, { ...existing, ...n, content, favorite, isFavorite: favorite });
      } else {
        map.set(key, n);
      }
    });
  }
  return Array.from(map.values());
}

// Thrown when a daily note is moved to a day that has one already
class DayTakenError extends Error {
  constructor() {
    super('That day already has a note, so this one was not moved.');
    this.name = 'DayTakenError';
    this.code = 'day-taken';
  }
}

export function NoteProvider({ children }) {
  const { currentUser } = useAuth();
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const notesRef = useRef([]);
  const mutationSeqRef = useRef(0);
  // The notes last seen in the stored list, by key. Tells a note deleted elsewhere from one that was never there,
  // and text cleared elsewhere from a stored blank whose text is only in the sub-collection
  const storedRef = useRef(new Map());
  // Changes are refused until the stored data is read, so that they cannot replace it
  const { status, whenReady, markReady, markFailed } = useReadStatus(currentUser);

  // Nobody signed in: clear the state while rendering, not in an effect.
  useOnSignOut(currentUser, () => {
    notesRef.current = [];
    setNotes([]);
    setLoading(false);
    setError(null);
  });

  useEffect(() => {
    if (!currentUser) return;

    const userDocRef = doc(db, 'users', currentUser.uid);
    let isMounted = true;
    storedRef.current = new Map();

    // Helper to read legacy/vanilla subcollections: /users/{userId}/notes and /users/{userId}/generalNotes
    async function fetchSubcollections() {
      const subNotes = [];
      // False when a sub-collection could not be read; an empty cache resolves instead of failing
      let complete = true;
      try {
        const dailyCol = collection(db, 'users', currentUser.uid, 'notes');
        const dailySnap = await getDocs(dailyCol);
        if (dailySnap?.metadata?.fromCache) complete = false;
        if (dailySnap && !dailySnap.empty) {
          dailySnap.forEach(d => {
            const data = d.data() || {};
            const content = data.content || data.note || '';
            const dateStr = data.date || d.id;
            subNotes.push(normalizeNote({
              id: d.id,
              type: 'daily',
              date: dateStr,
              title: dateStr,
              content,
              favorite: data.favorite !== undefined ? Boolean(data.favorite) : Boolean(data.isFavorite),
              createdAt: data.createdAt,
              updatedAt: data.updatedAt
            }));
          });
        }
      } catch (err) {
        console.warn("Error reading daily notes subcollection:", err);
        complete = false;
      }

      try {
        const generalCol = collection(db, 'users', currentUser.uid, 'generalNotes');
        const genSnap = await getDocs(generalCol);
        if (genSnap?.metadata?.fromCache) complete = false;
        if (genSnap && !genSnap.empty) {
          genSnap.forEach(d => {
            const data = d.data() || {};
            const content = data.content || data.note || '';
            const title = data.title || 'Untitled Note';
            subNotes.push(normalizeNote({
              id: d.id,
              type: 'general',
              title,
              content,
              favorite: data.favorite !== undefined ? Boolean(data.favorite) : Boolean(data.isFavorite),
              createdAt: data.createdAt,
              updatedAt: data.updatedAt
            }));
          });
        }
      } catch (err) {
        console.warn("Error reading general notes subcollection:", err);
        complete = false;
      }

      return { subNotes, complete };
    }

    // Initial fetch via getDoc and subcollections
    async function initialFetch() {
      try {
        const [docSnap, { subNotes, complete }] = await Promise.all([
          getDoc(userDocRef),
          fetchSubcollections()
        ]);

        let rootNotes = [];
        if (docSnap && docSnap.exists()) {
          const data = docSnap.data();
          if (data.notes) {
            rootNotes = extractNotes(data.notes);
            // The listener may have seen a newer list already
            rootNotes.forEach(n => {
              if (!storedRef.current.has(noteKey(n))) storedRef.current.set(noteKey(n), n);
            });
          }
          if (data.dailyNotes && typeof data.dailyNotes === 'object') {
            rootNotes = mergeNotes(rootNotes, extractNotes(data.dailyNotes));
          }
          if (data.generalNotes && typeof data.generalNotes === 'object') {
            rootNotes = mergeNotes(rootNotes, extractNotes(data.generalNotes));
          }
        }

        if (isMounted) {
          const combined = mergeNotes(rootNotes, subNotes);
          setNotes(prev => {
            const merged = mergeNotes(combined, prev);
            const next = JSON.stringify(prev) === JSON.stringify(merged) ? prev : merged;
            notesRef.current = next;
            return next;
          });
          // Only the server's answer counts: a cached document can be empty or partial.
          // What did load is shown either way, but changes stay refused unless it is everything.
          if (complete && !docSnap?.metadata?.fromCache) markReady(currentUser.uid);
          else markFailed(currentUser.uid);
          // If subcollection or legacy notes exist and root doc didn't have them all, sync to root doc
          if (combined.length > 0 && combined.length > rootNotes.length) {
            try {
              const sanitized = combined.map(n => ({
                id: n.id || createId('note_'),
                type: n.type || 'daily',
                title: n.title ? String(n.title).trim() : '',
                date: n.date || null,
                content: n.content ? String(n.content).trim() : '',
                favorite: Boolean(n.favorite),
                isFavorite: Boolean(n.isFavorite),
                createdAt: n.createdAt || Date.now(),
                updatedAt: Date.now()
              }));
              await setDoc(userDocRef, {
                notes: sanitized,
                lastUpdated: Date.now(),
                lastUpdatedBy: 'notes_sync'
              }, { merge: true });
            } catch (syncErr) {
              console.warn("Error syncing merged notes to user doc:", syncErr);
            }
          }
        }
      } catch (error) {
        logError("Error loading notes initial fetch:", error);
        if (isMounted) markFailed(currentUser.uid);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();

    // Real-time onSnapshot listener on root user doc
    const unsubscribeDoc = onSnapshot(userDocRef, (docSnap) => {
      if (!isMounted) return;
      if (docSnap && docSnap.exists()) {
        const data = docSnap.data();
        let parsed = [];
        let removed = new Set();
        let before = new Map();
        if (data.notes) {
          parsed = extractNotes(data.notes);
          before = storedRef.current;
          const seen = new Map(parsed.map(n => [noteKey(n), n]));
          // Only the server's own answer can show that a note is gone. A cached or unconfirmed list can
          // be behind, so it only adds to what was seen
          if (docSnap.metadata?.fromCache || docSnap.metadata?.hasPendingWrites) {
            storedRef.current = new Map([...before, ...seen]);
          } else {
            removed = new Set([...before.keys()].filter(key => !seen.has(key)));
            storedRef.current = seen;
          }
        } else if (data.dailyNotes || data.generalNotes) {
          parsed = mergeNotes(extractNotes(data.dailyNotes || {}), extractNotes(data.generalNotes || {}));
        }
        if (parsed.length > 0 || removed.size > 0) {
          setNotes(prev => {
            // Without this, the next save here would write a deleted note back
            const kept = prev.filter(n => !removed.has(noteKey(n))).map(n => {
              // Text or a star that the stored list had and no longer has was taken away on purpose.
              // Drop it here too, or the merge below would keep it
              const stored = before.get(noteKey(n));
              const now = stored && storedRef.current.get(noteKey(n));
              if (!now) return n;
              const cleared = hasText(stored) && !hasText(now) ? { content: '' } : {};
              const unstarred = stored.favorite && !now.favorite ? { favorite: false, isFavorite: false } : {};
              return { ...n, ...cleared, ...unstarred };
            });
            const merged = mergeNotes(parsed, kept);
            const next = JSON.stringify(prev) === JSON.stringify(merged) ? prev : merged;
            notesRef.current = next;
            return next;
          });
        }
      }
      setLoading(false);
    }, (error) => {
      logError("Error in NoteContext onSnapshot listener:", error);
      if (isMounted) setLoading(false);
    });

    return () => {
      isMounted = false;
      if (typeof unsubscribeDoc === 'function') unsubscribeDoc();
    };
  }, [currentUser, markReady, markFailed]);

  // A moved daily note leaves its copy under the old date, which the next load would read back
  async function removeMovedCopy(noteId, oldDate, newDate) {
    const daily = notesRef.current.filter(n => n.type === 'daily');
    // Another note may rely on the old copy. Notes sharing a date collapse into one on reload,
    // so after a move onto an occupied date the old copy may be the only one left.
    if (daily.some(n => n.date === oldDate) || daily.some(n => n.id !== noteId && n.date === newDate)) return;

    try {
      await deleteDoc(doc(db, 'users', currentUser.uid, 'notes', oldDate));
    } catch (deleteError) {
      setError('The note was moved, but its old copy could not be removed, so it may come back.');
      logError("Error removing the old copy of a moved note:", deleteError);
    }
  }

  async function saveNotes(newNotes) {
    if (!currentUser) return;

    const prevNotes = notesRef.current;
    const prevById = new Map(prevNotes.map(n => [n.id, n]));
    const noteFields = ['type', 'title', 'date', 'content', 'favorite', 'isFavorite'];

    // Sanitize payload to never pass undefined to Firestore (Rule 5).
    // A note keeps its own updatedAt; only a changed note gets a new one.
    const sanitizedNotes = newNotes.map(n => ({
      id: n.id || createId('note_'),
      type: n.type || 'daily',
      title: n.title !== undefined && n.title !== null ? String(n.title) : '',
      date: n.date || null,
      content: n.content !== undefined && n.content !== null ? String(n.content) : '',
      favorite: Boolean(n.favorite),
      isFavorite: Boolean(n.isFavorite),
      createdAt: n.createdAt || Date.now(),
      updatedAt: n.updatedAt || Date.now()
    }));

    // Only notes that are new or differ from the current state are written to their sub-collection.
    const changedNotes = sanitizedNotes.filter(note => {
      const prev = prevById.get(note.id);
      return !prev || noteFields.some(field => prev[field] !== note[field]);
    });

    const seq = ++mutationSeqRef.current;
    notesRef.current = sanitizedNotes;
    setNotes(sanitizedNotes);
    setError(null);

    try {
      const userDocRef = doc(db, 'users', currentUser.uid);
      const payload = {
        notes: sanitizedNotes,
        lastUpdated: Date.now(),
        lastUpdatedBy: 'react_notes_page'
      };
      assertWithinLimit(payload);
      await setDoc(userDocRef, payload, { merge: true });

      // Best-effort dual-write to subcollections for full backward compatibility
      for (const note of changedNotes) {
        if (note.type === 'daily' && note.date) {
          try {
            const subRef = doc(db, 'users', currentUser.uid, 'notes', note.date);
            await setDoc(subRef, {
              note: note.content,
              content: note.content,
              date: note.date,
              type: 'daily',
              favorite: Boolean(note.favorite),
              updatedAt: Date.now()
            }, { merge: true });
            const oldDate = prevById.get(note.id)?.date;
            if (oldDate && oldDate !== note.date) await removeMovedCopy(note.id, oldDate, note.date);
          } catch {
            // Ignore subcollection write errors
          }
        } else if (note.type === 'general' && note.id) {
          try {
            const subRef = doc(db, 'users', currentUser.uid, 'generalNotes', note.id);
            await setDoc(subRef, {
              title: note.title || 'Untitled Note',
              note: note.content,
              content: note.content,
              type: 'general',
              favorite: Boolean(note.favorite),
              updatedAt: Date.now()
            }, { merge: true });
          } catch {
            // Ignore subcollection write errors
          }
        }
      }
    } catch (saveError) {
      if (mutationSeqRef.current === seq) {
        notesRef.current = prevNotes;
        setNotes(prevNotes);
      }
      setError(userMessageFor(saveError, 'Failed to save note. Please try again.'));
      logError("Error saving notes:", saveError);
      throw saveError;
    }
  }

  const findDay = (date) => notesRef.current.find(n => n.type === 'daily' && n.date === date);

  // Resolves with the id of the note: the new one, or the one the day already had
  function addNote(titleOrDate, content = '', type = 'daily') {
    const todayStr = formatLocalDateStr();
    const trimmedTitleOrDate = typeof titleOrDate === 'string' ? titleOrDate.trim() : titleOrDate;
    const trimmedContent = typeof content === 'string' ? content.trim() : '';

    // One note per day: a second one would hide the first
    const sameDay = type === 'daily' && findDay(trimmedTitleOrDate || todayStr);
    if (sameDay) {
      const current = sameDay.content.trim();
      if (!trimmedContent || current === trimmedContent) return Promise.resolve(sameDay.id);
      return updateNote(sameDay.id, { content: current ? `${sameDay.content}\n\n${trimmedContent}` : trimmedContent })
        .then(() => sameDay.id);
    }

    const newNote = {
      id: createId('note_'),
      type: type,
      title: type === 'general' ? (trimmedTitleOrDate || 'Untitled Note') : todayStr,
      date: type === 'daily' ? (trimmedTitleOrDate || todayStr) : null,
      content: trimmedContent,
      favorite: false,
      isFavorite: false,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    return saveNotes([newNote, ...notesRef.current]).then(() => newNote.id);
  }

  function updateNote(noteId, updates) {
    if (updates.date) {
      const sameDay = findDay(updates.date);
      if (sameDay && sameDay.id !== noteId) return Promise.reject(new DayTakenError());
    }
    const updatedNotes = notesRef.current.map(n => {
      if (n.id === noteId) {
        return {
          ...n,
          ...updates,
          favorite: updates.favorite !== undefined ? updates.favorite : (updates.isFavorite !== undefined ? updates.isFavorite : n.favorite),
          isFavorite: updates.favorite !== undefined ? updates.favorite : (updates.isFavorite !== undefined ? updates.isFavorite : n.isFavorite),
          updatedAt: Date.now()
        };
      }
      return n;
    });
    return saveNotes(updatedNotes);
  }

  function toggleFavorite(noteId) {
    const updatedNotes = notesRef.current.map(n => {
      if (n.id === noteId) {
        const nextFav = !n.favorite;
        return { ...n, favorite: nextFav, isFavorite: nextFav, updatedAt: Date.now() };
      }
      return n;
    });
    return saveNotes(updatedNotes);
  }

  async function deleteNote(noteId) {
    const noteToDelete = notesRef.current.find(n => n.id === noteId);

    // The sub-collection copy goes first. It is read again on the next load,
    // so a note whose copy could not be deleted is kept and the failure is reported.
    if (currentUser && noteToDelete) {
      let path = null;
      if (noteToDelete.type === 'daily' && noteToDelete.date) path = ['notes', noteToDelete.date];
      else if (noteToDelete.type === 'general' && noteToDelete.id) path = ['generalNotes', noteToDelete.id];

      if (path) {
        try {
          await deleteDoc(doc(db, 'users', currentUser.uid, ...path));
        } catch (deleteError) {
          setError(userMessageFor(deleteError, 'Failed to delete note. Please try again.'));
          logError("Error deleting note:", deleteError);
          throw deleteError;
        }
      }
    }

    // Read after the wait, so that a change made meanwhile is kept
    return saveNotes(notesRef.current.filter(n => n.id !== noteId));
  }

  function clearError() {
    setError(null);
  }

  const value = {
    status,
    notes,
    loading,
    error,
    clearError,
    addNote: (...args) => whenReady(() => addNote(...args)),
    updateNote: (...args) => whenReady(() => updateNote(...args)),
    deleteNote: (...args) => whenReady(() => deleteNote(...args)),
    toggleFavorite: (...args) => whenReady(() => toggleFavorite(...args)),
    saveNotes: (...args) => whenReady(() => saveNotes(...args))
  };

  return (
    <NoteContext.Provider value={value}>
      {children}
    </NoteContext.Provider>
  );
}
