import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { friendlyAuthError } from '../utils/authErrors';
import { CURRENT_TERMS_VERSION } from '../config/legal';

export default function Register() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { currentUser, signup, signInWithGoogle } = useAuth();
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

  async function handleSubmit(e) {
    e.preventDefault();
    if (password !== confirmPassword) {
      return setError('Passwords do not match');
    }
    if (!agreeTerms) {
      return setError('You must agree to the Terms of Service, Terms and Conditions, and Privacy Policy to register.');
    }
    try {
      setError('');
      setLoading(true);
      await signup(email, password, { agreedToTerms: true, termsVersion: CURRENT_TERMS_VERSION });
      navigate('/');
    } catch (err) {
      setError(friendlyAuthError(err?.code));
    }
    setLoading(false);
  }

  async function handleGoogleSignup() {
    try {
      setError('');
      setLoading(true);
      await signInWithGoogle({ agreedToTerms: agreeTerms, termsVersion: CURRENT_TERMS_VERSION });
      navigate('/');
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
            <i className="fas fa-user icon-prefix" aria-hidden="true"></i>
            <span>Register</span>
          </h2>
          {error && <div className="error-message" role="alert" style={{ display: 'block' }}>{error}</div>}

          <button id="google-signin-btn" className="google-signin-btn" onClick={handleGoogleSignup} disabled={loading}>
              <img src="/assets/images/google-logo.svg" alt="Google" className="google-logo" />
              Continue with Google
          </button>
          
          <div className="auth-divider">
              <span>or</span>
          </div>
          
          <form id="register-form" onSubmit={handleSubmit}>
              <label htmlFor="register-email" className="visually-hidden">Email</label>
              <input 
                id="register-email"
                type="email" 
                placeholder="Email" 
                required 
                autoComplete="username"
                value={email}
                onChange={e => setEmail(e.target.value)}
              />
              <label htmlFor="register-password" className="visually-hidden">Password</label>
              <input 
                id="register-password"
                type="password" 
                placeholder="Password" 
                required 
                autoComplete="new-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
              <label htmlFor="register-confirm-password" className="visually-hidden">Confirm password</label>
              <input 
                id="register-confirm-password"
                type="password" 
                placeholder="Confirm Password" 
                required 
                autoComplete="new-password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
              />
              <div className="terms-checkbox-group">
                <label className="terms-checkbox-label" htmlFor="register-terms-checkbox">
                  <input 
                    type="checkbox" 
                    id="register-terms-checkbox"
                    checked={agreeTerms} 
                    onChange={e => setAgreeTerms(e.target.checked)} 
                  />
                  <span>
                    I agree to the <a href="/terms" target="_blank" rel="noopener noreferrer">Terms of Service</a>,{' '}
                    <a href="/terms-and-conditions" target="_blank" rel="noopener noreferrer">Terms and Conditions</a> and{' '}
                    <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
                  </span>
                </label>
              </div>
              <button type="submit" disabled={loading}>
                <i className="fas fa-user icon-prefix" aria-hidden="true"></i>
                <span>Register</span>
              </button>
          </form>
          <p className="auth-switch">Already have an account? <Link to="/login">Login</Link></p>
        </div>
      </div>
    </div>
  );
}
