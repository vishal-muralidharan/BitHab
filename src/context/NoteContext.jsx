import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { doc, getDoc, setDoc, deleteDoc, onSnapshot, collection, getDocs, runTransaction } from 'firebase/firestore';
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
    return Object.entries(rawNotes).map(([key, noteVal]) => {
      const value = typeof noteVal === 'object' && noteVal !== null ? noteVal : { content: noteVal };
      const note = { content: String(value.content || value.note || ''), favorite: Boolean(value.favorite || value.isFavorite) };
      // The key is the day of a daily note and the id of a general one
      return normalizeNote(/^\d{4}-\d{2}-\d{2}$/.test(key)
        ? { ...note, id: `note_${key}`, type: 'daily', date: key, title: key }
        : { ...note, id: key, type: 'general', title: value.title });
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

// Every note in the user document, with the two fields that older versions wrote
function notesOf(data) {
  const older = data.notesMigratedAt ? [] : [data.dailyNotes, data.generalNotes].map(extractNotes);
  return older.reduce(mergeNotes, extractNotes(data.notes));
}

// Never passes undefined to Firestore (Rule 5). A note keeps its own updatedAt.
const toStored = (n) => ({
  id: n.id || createId('note_'),
  type: n.type || 'daily',
  title: n.title !== undefined && n.title !== null ? String(n.title) : '',
  date: n.date || null,
  content: n.content !== undefined && n.content !== null ? String(n.content) : '',
  favorite: Boolean(n.favorite),
  isFavorite: Boolean(n.isFavorite),
  createdAt: n.createdAt || Date.now(),
  updatedAt: n.updatedAt || Date.now()
});

function readCopy(name, id, data) {
  const content = data.content || data.note || '';
  const favorite = data.favorite !== undefined ? Boolean(data.favorite) : Boolean(data.isFavorite);
  const { createdAt, updatedAt } = data;
  if (name === 'notes') {
    const date = data.date || id;
    return normalizeNote({ id, type: 'daily', date, title: date, content, favorite, createdAt, updatedAt });
  }
  return normalizeNote({ id, type: 'general', title: data.title || 'Untitled Note', content, favorite, createdAt, updatedAt });
}

/**
 * The copies that earlier versions kept in the sub-collections `notes` and `generalNotes`.
 * `complete` is false when one could not be read from the server; an empty cache resolves instead of failing.
 */
async function readCopies(uid) {
  const copies = [];
  let complete = true;
  for (const name of ['notes', 'generalNotes']) {
    try {
      const snap = await getDocs(collection(db, 'users', uid, name));
      if (snap?.metadata?.fromCache) complete = false;
      snap?.forEach(d => copies.push({ path: [name, d.id], note: readCopy(name, d.id, d.data() || {}) }));
    } catch (err) {
      console.warn(`Error reading the ${name} subcollection:`, err);
      complete = false;
    }
  }
  return { copies, complete };
}

/**
 * Makes the user document the only home of the notes: adds what only a copy or an older field holds, and marks the
 * document so that the copies are not read again. Runs once per account.
 *
 * A transaction, so that it decides on the server's data and undoes nothing that another device does meanwhile.
 * The copies stay where they are.
 */
async function moveNotes(uid, copies) {
  const userDocRef = doc(db, 'users', uid);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(userDocRef);
    if (!snap.exists() || snap.data().notesMigratedAt) return;
    const stored = notesOf(snap.data());
    const byKey = new Map(stored.map(n => [noteKey(n), n]));

    // Only a copy that adds something is needed. It is read again, because it may be deleted by now.
    const added = [];
    for (const { path, note } of copies) {
      const known = byKey.get(noteKey(note));
      if (known && (hasText(known) || !hasText(note)) && (known.favorite || !note.favorite)) continue;
      const fresh = await transaction.get(doc(db, 'users', uid, ...path));
      if (fresh.exists()) added.push(readCopy(path[0], path[1], fresh.data()));
    }

    const payload = {
      notes: mergeNotes(stored, added).map(toStored),
      notesMigratedAt: Date.now(),
      lastUpdated: Date.now(),
      lastUpdatedBy: 'notes_move'
    };
    assertWithinLimit(payload);
    transaction.set(userDocRef, payload, { merge: true });
  });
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

    async function initialFetch() {
      try {
        const docSnap = await getDoc(userDocRef);
        const data = (docSnap?.exists() && docSnap.data()) || {};
        const rootNotes = notesOf(data);
        // The listener may have seen a newer list already
        extractNotes(data.notes).forEach(n => {
          if (!storedRef.current.has(noteKey(n))) storedRef.current.set(noteKey(n), n);
        });

        const { copies, complete } = data.notesMigratedAt ? { copies: [], complete: true } : await readCopies(currentUser.uid);
        // Only the server's answer counts: a cached document can be empty or partial.
        const readAll = complete && !docSnap?.metadata?.fromCache;

        // Before changes are allowed, so that the move cannot undo one
        if (isMounted && readAll && !data.notesMigratedAt) {
          try {
            await moveNotes(currentUser.uid, copies);
          } catch (moveError) {
            // Everything was read, so the notes can be used. The next save or visit finishes the move.
            console.warn('Could not move the notes to the user document:', moveError);
          }
        }

        if (isMounted) {
          const combined = mergeNotes(rootNotes, copies.map(copy => copy.note));
          setNotes(prev => {
            const merged = mergeNotes(combined, prev);
            const next = JSON.stringify(prev) === JSON.stringify(merged) ? prev : merged;
            notesRef.current = next;
            return next;
          });
          // What did load is shown either way, but changes stay refused unless it is everything.
          if (readAll) markReady(currentUser.uid);
          else markFailed(currentUser.uid);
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
        } else {
          parsed = notesOf(data);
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

  // An earlier version left a copy under the old date. The account export still reads it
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
    const sanitizedNotes = newNotes.map(toStored);

    const seq = ++mutationSeqRef.current;
    notesRef.current = sanitizedNotes;
    setNotes(sanitizedNotes);
    setError(null);

    try {
      const userDocRef = doc(db, 'users', currentUser.uid);
      const payload = {
        notes: sanitizedNotes,
        // Changes are allowed only after every copy was read, so this list is complete
        notesMigratedAt: Date.now(),
        lastUpdated: Date.now(),
        lastUpdatedBy: 'react_notes_page'
      };
      assertWithinLimit(payload);
      await setDoc(userDocRef, payload, { merge: true });

      const moved = sanitizedNotes.filter(note => note.type === 'daily' && note.date).flatMap(note => {
        const oldDate = prevNotes.find(n => n.id === note.id)?.date;
        return oldDate && oldDate !== note.date ? [{ note, oldDate }] : [];
      });
      for (const { note, oldDate } of moved) await removeMovedCopy(note.id, oldDate, note.date);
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

    // The copy that an earlier version made goes first, so that a deleted note is gone everywhere.
    // When it cannot be deleted, the note is kept and the failure is reported.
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
