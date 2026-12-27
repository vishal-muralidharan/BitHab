import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { onPasswordRecovery, updatePassword } from '../api/auth';
import { auth } from '../config/supabase';
import { friendlyAuthError } from '../utils/authErrors';

/** Opened by the link in the reset email, which signs the person in. Without such a link nothing can be changed here. */
export default function ResetPassword() {
  const [isAllowed, setIsAllowed] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    document.body.classList.add('auth-page');
    return () => document.body.classList.remove('auth-page');
  }, []);

  useEffect(() => onPasswordRecovery(auth, () => setIsAllowed(true)), []);

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSaving) return;
    if (!password || password !== confirmPassword) {
      setError(password ? 'Passwords do not match' : 'Enter a new password.');
      return;
    }
    setError('');
    setIsSaving(true);
    try {
      await updatePassword(auth, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(friendlyAuthError(err?.code, 'Could not change the password. Please try again.'));
      setIsSaving(false);
    }
  }

  return (
    <div className="auth-page">
      <main id="auth-container">
        <div className="auth-form-wrapper">
          <h1 className="auth-title">
            <i className="fas fa-key icon-prefix" aria-hidden="true"></i>
            <span>New password</span>
          </h1>
          {error && <div className="error-message" role="alert" style={{ display: 'block' }}>{error}</div>}
          {isAllowed ? (
            <form onSubmit={handleSubmit} noValidate>
              <label htmlFor="reset-password" className="visually-hidden">New password</label>
              <input
                id="reset-password"
                type="password"
                placeholder="New password"
                autoComplete="new-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
              <label htmlFor="reset-confirm-password" className="visually-hidden">Confirm new password</label>
              <input
                id="reset-confirm-password"
                type="password"
                placeholder="Confirm new password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
              />
              <button type="submit" disabled={isSaving}>
                <i className="fas fa-key icon-prefix" aria-hidden="true"></i>
                <span>{isSaving ? 'Saving...' : 'Save password'}</span>
              </button>
            </form>
          ) : (
            <p className="auth-helper">
              This link has expired or was used already. <Link to="/login">Go to the login page</Link> and choose
              &quot;Forgot your password?&quot; to get a new one.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
