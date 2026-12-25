import { useEffect, useId, useRef, useState } from 'react';
import { FOCUSABLE, keepTabInside } from '../../utils/focusTrap';

// The open dialogs, the one on top last. Only that one answers the keyboard.
const openDialogs = [];

/**
 * Accessible dialog shell: backdrop, title with a close button, and the content you pass in.
 * Render it only while it is open. It sets role="dialog" and aria-modal, labels itself with its title,
 * moves focus into the dialog (unless a child already took it, for example with autoFocus),
 * keeps Tab and Shift+Tab inside, closes on Escape and on a backdrop click, and gives focus back
 * to the element that had it before the dialog opened.
 *
 * label names the dialog instead of the title. Without a title there is no header: the content brings its own,
 * with its own close button, and the dialog itself takes focus.
 */
export default function Modal({ title, label, className = '', onClose, children }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const titleRef = useRef(null);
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
      const first = titleRef.current && dialog.querySelector(FOCUSABLE);
      (first || dialog).focus();
    }

    openDialogs.push(dialog);

    function handleKeyDown(e) {
      if (openDialogs.at(-1) !== dialog) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      keepTabInside(e, dialog);
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      openDialogs.splice(openDialogs.indexOf(dialog), 1);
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
        className={`custom-modal ${className}`.trim()}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-labelledby={label ? undefined : titleId}
        tabIndex={-1}
      >
        {title && (
          <div className="custom-modal-header">
            <h3 id={titleId} ref={titleRef} className="custom-modal-title">{title}</h3>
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
        )}
        {children}
      </div>
    </div>
  );
}
