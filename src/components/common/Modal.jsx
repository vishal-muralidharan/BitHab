import { useEffect, useId, useRef, useState } from 'react';
import { FOCUSABLE, keepTabInside } from '../../utils/focusTrap';

/**
 * Accessible dialog shell: backdrop, title with a close button, and the content you pass in.
 * Render it only while it is open. It sets role="dialog" and aria-modal, labels itself with its title,
 * moves focus into the dialog (unless a child already took it, for example with autoFocus),
 * keeps Tab and Shift+Tab inside, closes on Escape and on a backdrop click, and gives focus back
 * to the element that had it before the dialog opened.
 */
export default function Modal({ title, onClose, children }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  // The element that had focus when the dialog opened; read once, before the children take focus
  const [opener] = useState(() => (typeof document !== 'undefined' ? document.activeElement : null));

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    if (!dialog.contains(document.activeElement)) {
      const first = dialog.querySelector(FOCUSABLE);
      (first || dialog).focus();
    }

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      keepTabInside(e, dialog);
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) {
        opener.focus();
      }
    };
  }, [opener]);

  return (
    <div
      className="custom-modal-overlay show"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="custom-modal"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="custom-modal-header">
          <h3 id={titleId} className="custom-modal-title">{title}</h3>
          <button
            type="button"
            className="custom-modal-close"
            onClick={onClose}
            aria-label="Close dialog"
            style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '1.1rem' }}
          >
            <i className="fas fa-times" aria-hidden="true"></i>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
