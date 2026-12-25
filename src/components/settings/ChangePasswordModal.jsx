import { useState } from 'react';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import Modal from '../common/Modal';
import { friendlyAuthError } from '../../utils/authErrors';
import { logError } from '../../utils/reportError';

const EMPTY = { current: '', next: '', confirm: '' };
const FIELDS = [
  ['current', 'Current password', 'current-password'],
  ['next', 'New password', 'new-password'],
  ['confirm', 'Confirm new password', 'new-password']
];
const WRONG_PASSWORD = ['auth/wrong-password', 'auth/invalid-credential'];
// What a person can put right themselves, so not worth a report
const EXPECTED = [...WRONG_PASSWORD, 'auth/weak-password', 'auth/password-does-not-meet-requirements', 'auth/too-many-requests'];

function problemWith({ current, next, confirm }) {
  if (!current || !next || !confirm) return 'Fill in all three fields.';
  if (next !== confirm) return 'The new passwords do not match.';
  if (next === current) return 'The new password is the same as the current one.';
  return '';
}

export default function ChangePasswordModal({ user, onSaved, onClose }) {
  const [passwords, setPasswords] = useState(EMPTY);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    if (isSaving) return;
    const problem = problemWith(passwords);
    setError(problem);
    if (problem) return;

    setIsSaving(true);
    // Not kept in the form from here on, whether this works or not
    setPasswords(EMPTY);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, passwords.current));
      await updatePassword(user, passwords.next);
      onSaved();
    } catch (err) {
      const code = err?.code;
      // Only the code: the error itself can carry details of the request
      if (!EXPECTED.includes(code)) logError('Could not change the password:', new Error(code || 'unknown'));
      setError(WRONG_PASSWORD.includes(code)
        ? 'The current password is not correct.'
        : friendlyAuthError(code, 'Could not change the password. Please try again.'));
      setIsSaving(false);
    }
  };

  return (
    <Modal title="Change password" onClose={() => { if (!isSaving) onClose(); }}>
      <form onSubmit={save} noValidate>
        <div className="custom-modal-body account-form">
          {/* Tells a password manager which account this is */}
          <input type="text" name="username" autoComplete="username" value={user.email || ''} readOnly hidden />
          {FIELDS.map(([field, label, autoComplete], i) => (
            <div key={field}>
              <label htmlFor={`password-${field}`}>{label}</label>
              <input
                id={`password-${field}`}
                type="password"
                value={passwords[field]}
                onChange={e => setPasswords(prev => ({ ...prev, [field]: e.target.value }))}
                autoComplete={autoComplete}
                aria-describedby={error ? 'password-error' : undefined}
                autoFocus={i === 0}
              />
            </div>
          ))}
          {error && (
            <div id="password-error" role="alert" className="form-error">
              <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
              <span>{error}</span>
            </div>
          )}
        </div>
        <div className="custom-modal-footer">
          <button type="button" className="custom-modal-btn custom-modal-btn-secondary" onClick={onClose} disabled={isSaving}>Cancel</button>
          <button type="submit" className="custom-modal-btn custom-modal-btn-primary" disabled={isSaving}>
            {isSaving ? 'Changing...' : 'Change password'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
