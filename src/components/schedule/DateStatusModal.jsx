export default function DateStatusModal({ effectiveTargetName, dateModalStr, modalDateState, handleSetModalDateStatus, onClose }) {
  return (
    <div
      className="custom-modal-overlay show"
      role="dialog"
      aria-modal="true"
      aria-label={`Date Actions for ${dateModalStr}`}
      onClick={onClose}
    >
      <div className="custom-modal schedule-modal" onClick={e => e.stopPropagation()}>
        <div className="custom-modal-header">
          <h3 className="custom-modal-title">{effectiveTargetName} — {dateModalStr}</h3>
          <button
            type="button"
            className="schedule-modal-close-btn"
            aria-label="Close date status modal"
            onClick={onClose}
          >
            <i className="fas fa-times" aria-hidden="true"></i>
          </button>
        </div>
        <div className="custom-modal-body date-status-actions">
          <button
            type="button"
            className={`status-action-btn planned ${modalDateState.dotVariant === 'planned' || modalDateState.dotVariant === 'missed' ? 'active' : ''}`}
            onClick={() => handleSetModalDateStatus('planned')}
          >
            Mark Planned
          </button>
          <button
            type="button"
            className={`status-action-btn completed ${modalDateState.isLogged ? 'active' : ''}`}
            onClick={() => handleSetModalDateStatus('completed')}
          >
            Mark Completed
          </button>
          <button
            type="button"
            className={`status-action-btn skipped ${modalDateState.isSkipped ? 'active' : ''}`}
            onClick={() => handleSetModalDateStatus('skipped')}
          >
            Mark Skipped
          </button>
          <button
            type="button"
            className="status-action-btn none"
            onClick={() => handleSetModalDateStatus('none')}
          >
            Remove from Schedule
          </button>
        </div>
      </div>
    </div>
  );
}
