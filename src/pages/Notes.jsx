import { useState, useEffect, useRef } from 'react';
import ConfirmModal from '../components/common/ConfirmModal';
import { useNotes } from '../context/NoteContext';
import { useOpenedItem } from '../hooks/useOpenedItem';
import { userMessageFor } from '../utils/docSize';
import { formatLocalDateStr } from '../utils/date';

/**
 * Adjusts a note textarea's height to fit all of its content.
 */
function resizeNoteTextarea(el) {
  if (!el) return;
  // Hold the card open while measuring: a shorter page, even for a moment, makes the browser scroll up
  const card = el.parentElement;
  card.style.minHeight = `${card.offsetHeight}px`;
  el.style.height = 'auto';
  // scrollHeight leaves out the border, which the height of a border-box element includes
  const border = el.offsetHeight - el.clientHeight;
  el.style.height = `${Math.max(el.scrollHeight + border, 76)}px`;
  card.style.minHeight = '';
}

export default function Notes() {
  const { notes, status, error: contextError, clearError, addNote, updateNote, toggleFavorite, deleteNote } = useNotes();
  const [activeType, setActiveType] = useState('daily');
  const [currentFilter, setCurrentFilter] = useState('all');
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [errorMsg, setErrorMsg] = useState('');
  // A date being typed goes through other valid dates, so it is saved after a pause or on leaving the box
  const [dateDrafts, setDateDrafts] = useState({});
  const [noteToOpen, setNoteToOpen] = useState(null);
  const gridRef = useRef(null);
  const draftsRef = useRef({});
  const timersRef = useRef({});
  const updateNoteRef = useRef(updateNote);
  const isMountedRef = useRef(true);
  const pendingDatesRef = useRef({});

  useEffect(() => {
    updateNoteRef.current = updateNote;
  }, [updateNote]);

  // From a search result
  useOpenedItem(status === 'ready', ({ id }) => {
    const note = notes.find(n => n.id === id);
    if (!note) return;
    setActiveType(note.type);
    setCurrentFilter('all');
    setNoteToOpen({ id });
  });

  const clearNoteTimer = (noteId) => {
    if (timersRef.current[noteId]) {
      clearTimeout(timersRef.current[noteId]);
      delete timersRef.current[noteId];
    }
  };

  const flushDraft = (noteId) => {
    clearNoteTimer(noteId);
    const pending = draftsRef.current[noteId];
    if (!pending) return;

    delete draftsRef.current[noteId];
    if (isMountedRef.current) {
      setDrafts(prev => {
        const { [noteId]: _removed, ...rest } = prev;
        return rest;
      });
    }

    Promise.resolve(updateNoteRef.current(noteId, pending)).catch(() => {
      if (isMountedRef.current) {
        setErrorMsg('Failed to save note. Please try again.');
      }
    });
  };

  const flushDate = (noteId) => {
    const pending = pendingDatesRef.current[noteId];
    if (!pending) return;
    clearTimeout(pending.timer);
    delete pendingDatesRef.current[noteId];
    if (isMountedRef.current) {
      setDateDrafts(prev => {
        const { [noteId]: _removed, ...rest } = prev;
        return rest;
      });
    }
    if (!pending.date) return;
    Promise.resolve(updateNoteRef.current(noteId, { date: pending.date })).catch((error) => {
      if (!isMountedRef.current) return;
      setErrorMsg(error?.code === 'day-taken' ? error.message : 'Failed to update note date. Please try again.');
    });
  };

  useEffect(() => {
    isMountedRef.current = true;
    const pendingDates = pendingDatesRef.current;
    const timers = timersRef.current;
    const draftsMap = draftsRef.current;
    return () => {
      isMountedRef.current = false;
      Object.entries(pendingDates).forEach(([noteId, pending]) => {
        clearTimeout(pending.timer);
        delete pendingDates[noteId];
        if (pending.date) Promise.resolve(updateNoteRef.current(noteId, { date: pending.date })).catch(() => {});
      });
      const pendingIds = new Set([
        ...Object.keys(timers),
        ...Object.keys(draftsMap)
      ]);
      pendingIds.forEach((noteId) => {
        if (timers[noteId]) {
          clearTimeout(timers[noteId]);
          delete timers[noteId];
        }
        const pending = draftsMap[noteId];
        if (pending) {
          delete draftsMap[noteId];
          Promise.resolve(updateNoteRef.current(noteId, pending)).catch(() => {});
        }
      });
    };
  }, []);

  const filteredNotes = notes.filter(note => {
    if (note.type !== activeType) return false;
    if (currentFilter === 'favorites' && !note.favorite) return false;
    return true;
  });

  useEffect(() => {
    if (!gridRef.current) return;
    gridRef.current.querySelectorAll('.note-content-input').forEach(resizeNoteTextarea);
  }, [filteredNotes, activeType, currentFilter, drafts]);

  // Shows the note that a search result opened
  useEffect(() => {
    if (!noteToOpen) return;
    const card = [...(gridRef.current?.children || [])].find(el => el.dataset.noteId === noteToOpen.id);
    const text = card?.querySelector('.note-content-input');
    if (!text) return;
    // Safari on iPhone does not scroll to an element that gets focus
    text.focus({ preventScroll: true });
    text.scrollIntoView?.({ block: 'center' });
  }, [noteToOpen]);

  // Text wraps differently when the window changes width or the web font arrives
  useEffect(() => {
    let active = true;
    const resizeAll = () => {
      if (active) gridRef.current?.querySelectorAll('.note-content-input').forEach(resizeNoteTextarea);
    };
    window.addEventListener('resize', resizeAll);
    document.fonts?.ready.then(resizeAll);
    return () => {
      active = false;
      window.removeEventListener('resize', resizeAll);
    };
  }, []);

  const handleAddNewNote = async () => {
    const todayStr = formatLocalDateStr();
    try {
      setErrorMsg('');
      if (activeType === 'daily') {
        const id = await addNote(todayStr, '', 'daily');
        if (!isMountedRef.current) return;
        // The day may have a note already, and the Favorites filter could be hiding it
        setCurrentFilter('all');
        setNoteToOpen({ id });
      } else {
        await addNote('Untitled Note', '', 'general');
      }
    } catch (error) {
      if (isMountedRef.current) {
        setErrorMsg(userMessageFor(error, 'Failed to create note. Please try again.'));
      }
    }
  };

  const scheduleNoteDraft = (noteId, field, value) => {
    const nextDraft = {
      ...draftsRef.current[noteId],
      [field]: value
    };
    draftsRef.current[noteId] = nextDraft;
    setDrafts(prev => ({
      ...prev,
      [noteId]: nextDraft
    }));
    clearNoteTimer(noteId);
    timersRef.current[noteId] = setTimeout(() => {
      flushDraft(noteId);
    }, 800);
  };

  const handleContentChange = (noteId, newContent, targetEl) => {
    resizeNoteTextarea(targetEl);
    scheduleNoteDraft(noteId, 'content', newContent);
  };

  const handleTitleChange = (noteId, newTitle) => {
    scheduleNoteDraft(noteId, 'title', newTitle);
  };

  const handleDateChange = (noteId, newDate) => {
    clearTimeout(pendingDatesRef.current[noteId]?.timer);
    setErrorMsg('');
    setDateDrafts(prev => ({ ...prev, [noteId]: newDate }));
    // A half-typed date reads as empty. It stays in the box, and leaving the box brings the old date back
    pendingDatesRef.current[noteId] = {
      date: newDate,
      timer: newDate ? setTimeout(() => flushDate(noteId), 800) : null
    };
  };

  const handleToggleFavorite = (noteId) => {
    flushDraft(noteId);
    Promise.resolve(toggleFavorite(noteId)).catch(() => {
      if (isMountedRef.current) {
        setErrorMsg('Failed to update favorite status. Please try again.');
      }
    });
  };

  const requestDeleteNote = (note) => {
    const name = note.type === 'daily' ? (note.date || 'this daily note') : (note.title || 'this note');
    setConfirmDialog({
      message: `Are you sure you want to delete ${name}?`,
      onConfirm: async () => {
        clearNoteTimer(note.id);
        if (draftsRef.current[note.id]) {
          delete draftsRef.current[note.id];
          setDrafts(prev => {
            const { [note.id]: _removed, ...rest } = prev;
            return rest;
          });
        }
        try {
          await deleteNote(note.id);
        } catch {
          if (isMountedRef.current) {
            setErrorMsg('Failed to delete note. Please try again.');
          }
        }
        setConfirmDialog(null);
      }
    });
  };

  const formatDateDisplay = (dateStr) => {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr + 'T00:00:00');
      return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  return (
    <>
      <div className="notes-container">
        <div className="page-header">
          <h1>Notes</h1>
          <p className="page-subtitle">Capture thoughts inline with daily and general notes</p>
        </div>

        {/* Toolbar */}
        <div className="notes-toolbar">
          <div className="toolbar-left">
            <button 
              id="daily-notes-btn" 
              className={`note-type-btn ${activeType === 'daily' ? 'active' : ''}`}
              onClick={() => setActiveType('daily')}
            >
              <i className="fas fa-calendar-day"></i>
              Daily
            </button>
            <button 
              id="general-notes-btn" 
              className={`note-type-btn ${activeType === 'general' ? 'active' : ''}`}
              onClick={() => setActiveType('general')}
            >
              <i className="fas fa-sticky-note"></i>
              General
            </button>
          </div>

          <div className="toolbar-right">
            <div className="add-note-wrapper">
              <button id="add-note-btn" className="btn-primary" onClick={handleAddNewNote}>
                <i className="fas fa-plus"></i>
                New Note
              </button>
            </div>
            <div className="filter-group">
              <button 
                id="filter-all-btn" 
                className={`filter-btn ${currentFilter === 'all' ? 'active' : ''}`}
                onClick={() => setCurrentFilter('all')}
              >
                <i className="fas fa-list"></i>
                All
              </button>
              <button 
                id="filter-favorites-btn" 
                className={`filter-btn ${currentFilter === 'favorites' ? 'active' : ''}`}
                onClick={() => setCurrentFilter('favorites')}
              >
                <i className="fas fa-star"></i>
                Favorites
              </button>
            </div>
          </div>
        </div>

        {(errorMsg || contextError) && (
          <div
            className="notes-error-alert"
            role="alert"
            style={{
              color: 'var(--error-color)',
              marginBottom: '1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem'
            }}
          >
            <span>{errorMsg || contextError}</span>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => {
                setErrorMsg('');
                if (clearError) clearError();
              }}
            >
              <i className="fas fa-times" aria-hidden="true"></i>
            </button>
          </div>
        )}

        {/* Notes Grid */}
        {status === 'error' ? (
          <div role="alert" style={{ textAlign: 'center', padding: '2rem' }}>Your notes could not be loaded. Reload the page to try again.</div>
        ) : status !== 'ready' ? (
          <div style={{ textAlign: 'center', padding: '2rem', opacity: 0.7 }}>Loading notes...</div>
        ) : filteredNotes.length === 0 ? (
          <div id="empty-state" className="empty-state" style={{ display: 'flex' }}>
            <div className="empty-icon">
              <i className="fas fa-note-sticky"></i>
            </div>
            <h3>No notes yet</h3>
            <p>
              {currentFilter === 'favorites' 
                ? 'No favorite notes yet' 
                : `No ${activeType} notes yet. Click "New Note" to create one`}
            </p>
          </div>
        ) : (
          <div ref={gridRef} id="notes-grid" className="notes-grid">
            {filteredNotes.map(note => {
              const favIcon = note.favorite ? 'fas fa-star' : 'far fa-star';
              const draft = drafts[note.id];
              const dateValue = dateDrafts[note.id] ?? (note.date || '');
              const titleValue = draft?.title !== undefined ? draft.title : (note.title || '');
              const contentValue = draft?.content !== undefined ? draft.content : (note.content || '');

              return (
                <div key={note.id} className="note-card" data-note-id={note.id} data-type={note.type}>
                  <div className="note-header">
                    <div className="note-identifier">
                      {note.type === 'daily' ? (
                        <div className="note-date-display" title="Click to change date">
                          <i className="fas fa-calendar-day" aria-hidden="true"></i>
                          <span>{formatDateDisplay(dateValue || note.date) || 'Select date'}</span>
                          <input 
                            type="date" 
                            className="note-date-input" 
                            aria-label="Note date"
                            value={dateValue}
                            onChange={(e) => handleDateChange(note.id, e.target.value)}
                            onBlur={() => flushDate(note.id)}
                          />
                        </div>
                      ) : (
                        <input 
                          type="text" 
                          className="note-title-input" 
                          value={titleValue} 
                          placeholder="Note title"
                          aria-label="Note title"
                          onChange={(e) => handleTitleChange(note.id, e.target.value)}
                          onBlur={() => flushDraft(note.id)}
                        />
                      )}
                    </div>
                    <div className="note-actions">
                      <button 
                        className={`favorite-note-btn ${note.favorite ? 'is-favorite' : ''}`}
                        title="Toggle favorite"
                        aria-label="Toggle favorite"
                        onClick={() => handleToggleFavorite(note.id)}
                      >
                        <i className={favIcon} aria-hidden="true"></i>
                      </button>
                      <button 
                        className="delete-note-btn" 
                        title="Delete note"
                        aria-label="Delete note"
                        onClick={() => requestDeleteNote(note)}
                      >
                        <i className="fas fa-trash" aria-hidden="true"></i>
                      </button>
                    </div>
                  </div>
                  <textarea 
                    className="note-content-input" 
                    placeholder="Write your note here"
                    value={contentValue}
                    onChange={(e) => handleContentChange(note.id, e.target.value, e.target)}
                    onBlur={() => flushDraft(note.id)}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(confirmDialog)}
        title="Confirm"
        message={confirmDialog?.message}
        confirmLabel="Yes"
        cancelLabel="No"
        onConfirm={confirmDialog?.onConfirm}
        onCancel={() => setConfirmDialog(null)}
        isDanger
      />
    </>
  );
}
