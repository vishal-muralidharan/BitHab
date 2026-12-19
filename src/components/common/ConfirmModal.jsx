import Modal from './Modal';

/**
 * Confirm dialog built on Modal: Escape and backdrop close it, focus stays inside while it is open.
 */
export default function ConfirmModal({
  isOpen,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  isDanger = false,
  confirmDisabled = false,
  children
}) {
  if (!isOpen) return null;

  return (
    <Modal title={title} onClose={onCancel}>
      <div className="custom-modal-body">
        {message && <p className="custom-modal-message">{message}</p>}
        {children}
      </div>

      <div className="custom-modal-footer">
        <button 
          type="button" 
          className="custom-modal-btn custom-modal-btn-secondary" 
          onClick={onCancel}
        >
          {cancelLabel}
        </button>
        <button 
          type="button" 
          className={`custom-modal-btn ${isDanger ? 'custom-modal-btn-danger' : 'custom-modal-btn-primary'}`} 
          onClick={onConfirm}
          disabled={confirmDisabled}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
