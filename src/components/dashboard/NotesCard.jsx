import { useNavigate } from 'react-router-dom';

const NOTE_PLACEHOLDERS = {
  loading: 'Loading your notes...',
  error: 'Your notes could not be loaded. Reload the page to try again.',
  ready: 'Write your note for this day'
};

/** The dashboard's note box for one day. The text and its saving live in useDailyNoteDraft. */
export default function NotesCard({ compact, dateLabel, showAllButton, status, editorRef, draft, onFocus, onChange, onBlur }) {
  const navigate = useNavigate();

  return (
    <section 
      className={`notes-component ${compact ? 'compact-for-logging' : ''}`}
      onClick={(e) => {
        if (e.target.closest('.show-all-btn, .notes-editor, textarea, button')) return;
        navigate('/notes');
      }}
      style={{ cursor: 'pointer' }}
    >
      <div className="section-header">
        <h2><button type="button" className="section-title-link" onClick={(e) => { e.stopPropagation(); navigate('/notes'); }}>Notes</button></h2>
        {showAllButton && (
          <button 
            className="show-all-btn" 
            id="notes-show-all" 
            title="Show all notes"
            aria-label="Show all notes"
            onClick={(e) => {
              e.stopPropagation();
              navigate('/notes');
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M8 10L4 6h8l-4 4z" fill="currentColor"/>
            </svg>
          </button>
        )}
      </div>
      <div id="notes-preview" className="notes-preview">
        <div className="notes-date-header">
          📝 Notes for {dateLabel}:
        </div>
        <div className="notes-editor-container home-notes-editor-container">
          <textarea 
            ref={editorRef}
            className="notes-editor home-notes-editor"
            // Typing before the saved note arrives would overwrite it on blur
            disabled={status !== 'ready'}
            placeholder={NOTE_PLACEHOLDERS[status]}
            value={draft}
            onFocus={onFocus}
            onChange={e => onChange(e.target.value)}
            onBlur={onBlur}
            onClick={e => e.stopPropagation()}
          />
        </div>
      </div>
    </section>
  );
}
