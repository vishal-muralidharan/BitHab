import { useEffect, useRef, useState } from 'react';

const SAVE_ERROR = 'Could not save the note. Please try again.';

/**
 * The text of one day's note while it is being edited, and every way it gets saved:
 * leaving the box, changing the day (`saveNow`) and leaving the page.
 */
export function useDailyNoteDraft({ date, notes, addNote, updateNote, run }) {
  // Find daily note for the shown day
  const currentNote = notes.find(n => n.type === 'daily' && n.date === date);
  // null means no unsaved text: the box shows the saved note of the selected day.
  const [typedNote, setTypedNote] = useState(null);
  const draft = typedNote !== null ? typedNote : (currentNote ? currentNote.content : '');
  const [isEditing, setIsEditing] = useState(false);

  // Keep references for auto-save on unmount/navigation
  const draftRef = useRef(draft);
  const currentNoteRef = useRef(currentNote);
  const dateRef = useRef(date);
  const isEditingRef = useRef(isEditing);
  // The note functions change on every NoteProvider render, so the unmount effect reads them from refs
  const addNoteRef = useRef(addNote);
  const updateNoteRef = useRef(updateNote);

  useEffect(() => {
    draftRef.current = draft;
    currentNoteRef.current = currentNote;
    dateRef.current = date;
    isEditingRef.current = isEditing;
    addNoteRef.current = addNote;
    updateNoteRef.current = updateNote;
  }, [draft, currentNote, date, isEditing, addNote, updateNote]);

  // Auto-save pending note content if navigating or unmounting
  useEffect(() => {
    return () => {
      const text = draftRef.current;
      const existing = currentNoteRef.current;
      if (isEditingRef.current && text) {
        if (existing) {
          if (text !== existing.content) {
            updateNoteRef.current(existing.id, { content: text });
          }
        } else if (text.trim()) {
          addNoteRef.current(dateRef.current, text.trim(), 'daily');
        }
      }
    };
  }, []);

  // Saves what is being typed before another day takes over the box
  const saveNow = () => {
    if (!isEditing || !draft) return;
    if (currentNote) {
      if (draft !== currentNote.content) {
        updateNote(currentNote.id, { content: draft });
      }
    } else if (draft.trim()) {
      addNote(date, draft.trim(), 'daily');
    }
    setIsEditing(false);
    setTypedNote(null);
  };

  const onBlur = async () => {
    setIsEditing(false);
    setTypedNote(null);
    if (currentNote) {
      if (draft !== currentNote.content) {
        await run(() => updateNote(currentNote.id, { content: draft }), SAVE_ERROR);
      }
    } else if (draft && draft.trim()) {
      await run(() => addNote(date, draft.trim(), 'daily'), SAVE_ERROR);
    }
  };

  return {
    draft,
    onFocus: () => setIsEditing(true),
    onChange: setTypedNote,
    onBlur,
    saveNow
  };
}
