import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useFeatureFlags } from '../context/FeatureFlagContext';
import { useTheme } from '../context/ThemeContext';
import { friendlyAuthError } from '../utils/authErrors';
import { auth } from '../config/supabase';

const RESET_NOTICE = 'If an account exists for that email, a password reset email was sent.';

export default function Login() {
  const { isEnabled } = useFeatureFlags();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // Google comes back to this page, also when it did not work
  const [error, setError] = useState(() => (auth.redirectError ? friendlyAuthError(auth.redirectError.code) : ''));
  const [resetNotice, setResetNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const { currentUser, login, signInWithGoogle, resetPassword } = useAuth();
  const { isDarkMode, toggleDarkMode } = useTheme();
  const navigate = useNavigate();

  useEffect(() => {
    document.body.classList.add('auth-page');
    return () => {
      document.body.classList.remove('auth-page');
    };
  }, []);

  useEffect(() => {
    if (currentUser) {
      navigate('/', { replace: true });
    }
  }, [currentUser, navigate]);

  // Shown once
  useEffect(() => { auth.redirectError = null; }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      setError('');
      setLoading(true);
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(friendlyAuthError(err?.code));
    }
    setLoading(false);
  }

  async function handleResetPassword() {
    setError('');
    setResetNotice('');
    if (!email.trim()) {
      setError('Enter your email address above, then choose "Forgot your password?".');
      return;
    }
    try {
      setLoading(true);
      await resetPassword(email.trim());
      setResetNotice(RESET_NOTICE);
    } catch (err) {
      if (err?.code === 'auth/user-not-found') {
        // Same message as a success, so the form does not reveal which emails have an account
        setResetNotice(RESET_NOTICE);
      } else if (err?.code === 'auth/invalid-email') {
        setError('Enter a valid email address.');
      } else {
        setError(friendlyAuthError(err?.code));
      }
    }
    setLoading(false);
  }

  async function handleGoogleLogin() {
    try {
      setError('');
      setLoading(true);
      await signInWithGoogle();
    } catch (err) {
      setError(friendlyAuthError(err?.code));
    }
    setLoading(false);
  }

  return (
    <div className="auth-page">
      <header className="header">
        <h1 className="logo">
          <img src="/assets/images/logo-transparent-light.png" alt="BitHab Logo" className="logo-light" />
          <img src="/assets/images/logo-transparent-dark.png" alt="BitHab Logo" className="logo-dark" />
        </h1>
        <button id="theme-toggle" className="header-btn theme-toggle-btn" aria-label="Toggle dark/light mode" onClick={toggleDarkMode}>
          <i className={`fas ${isDarkMode ? 'fa-sun' : 'fa-moon'}`}></i>
        </button>
      </header>
      <div id="auth-container">
        <div className="auth-form-wrapper">
          <h2 className="auth-title">
            <i id="auth-title-icon" className="fas fa-lock icon-prefix" aria-hidden="true"></i>
            <span id="auth-title-text">Login</span>
          </h2>
          {error && <div className="error-message" role="alert" style={{ display: 'block' }}>{error}</div>}
          {resetNotice && <div role="status" style={{ color: 'var(--success-color)', marginBottom: '1rem' }}>{resetNotice}</div>}

          <div id="login-view">
            <button id="google-signin-btn" className="google-signin-btn" onClick={handleGoogleLogin} disabled={loading}>
                <img src="/assets/images/google-logo.svg" alt="Google" className="google-logo" />
                Continue with Google
            </button>
            
            <div className="auth-divider">
                <span>or</span>
            </div>
            
            <form id="login-form" onSubmit={handleSubmit}>
                <label htmlFor="login-email" className="visually-hidden">Email</label>
                <input 
                  id="login-email"
                  type="email" 
                  placeholder="Email" 
                  required 
                  autoComplete="username"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
                <label htmlFor="login-password" className="visually-hidden">Password</label>
                <input 
                  id="login-password"
                  type="password" 
                  placeholder="Password" 
                  required 
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
                <button type="submit" disabled={loading}>
                  <i className="fas fa-lock icon-prefix" aria-hidden="true"></i>
                  <span>Login</span>
                </button>
            </form>
            <p className="auth-helper">
              <button
                type="button"
                onClick={handleResetPassword}
                disabled={loading}
                style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 500, color: 'var(--accent-primary)', cursor: 'pointer' }}
              >
                Forgot your password?
              </button>
            </p>
            {isEnabled('signup') && (
              <p className="auth-switch">Don't have an account? <Link to="/register">Register</Link></p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
