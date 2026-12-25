import Modal from '../common/Modal';

export default function DateStatusModal({ effectiveTargetName, dateModalStr, modalDateState, handleSetModalDateStatus, onClose }) {
  return (
    <Modal
      title={`${effectiveTargetName} — ${dateModalStr}`}
      label={`Date Actions for ${dateModalStr}`}
      className="schedule-modal"
      onClose={onClose}
    >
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
    </Modal>
  );
}
