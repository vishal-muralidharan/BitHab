import { useState } from 'react';
import { updateProfile } from '../../api/auth';
import { auth } from '../../config/supabase';
import Modal from '../common/Modal';
import { friendlyAuthError } from '../../utils/authErrors';
import { logError } from '../../utils/reportError';

const MAX_NAME_LENGTH = 50;

/** onSaved gets the new name, because the user object is changed in place and React does not see that. */
export default function ChangeNameModal({ user, onSaved, onClose }) {
  const [name, setName] = useState(user.displayName || '');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    if (isSaving) return;
    const next = name.trim().replace(/\s+/g, ' ');
    if (!next) {
      setError('Enter a name.');
      return;
    }
    if ([...next].length > MAX_NAME_LENGTH) {
      setError(`Use at most ${MAX_NAME_LENGTH} characters.`);
      return;
    }
    setError('');
    setIsSaving(true);
    try {
      await updateProfile(auth, { displayName: next });
      onSaved(next);
    } catch (err) {
      logError('Could not change the display name:', err);
      setError(friendlyAuthError(err?.code, 'Could not save the name. Please try again.'));
      setIsSaving(false);
    }
  };

  return (
    <Modal title="Change name" onClose={() => { if (!isSaving) onClose(); }}>
      <form onSubmit={save} noValidate>
        <div className="custom-modal-body account-form">
          <label htmlFor="account-name">Display name</label>
          <input
            id="account-name"
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            autoComplete="name"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'account-name-error' : undefined}
            autoFocus
          />
          {error && (
            <div id="account-name-error" role="alert" className="form-error">
              <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
              <span>{error}</span>
            </div>
          )}
        </div>
        <div className="custom-modal-footer">
          <button type="button" className="custom-modal-btn custom-modal-btn-secondary" onClick={onClose} disabled={isSaving}>Cancel</button>
          <button type="submit" className="custom-modal-btn custom-modal-btn-primary" disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
