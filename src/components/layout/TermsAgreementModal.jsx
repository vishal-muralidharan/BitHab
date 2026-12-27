import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { CURRENT_TERMS_VERSION } from '../../config/legal';
import { useOnSignOut } from '../../hooks/useOnSignOut';
import { keepTabInside } from '../../utils/focusTrap';
import { logError } from '../../utils/reportError';

export default function TermsAgreementModal() {
  const { currentUser, agreedToTerms, termsVersion, consentPending, acceptTerms, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // The same account signing in again must tick the box again, and must not find the button still saving
  useOnSignOut(currentUser, () => {
    setAgreed(false);
    setLoading(false);
    setError('');
  });

  // Only mount when currentUser exists and has not agreed to the current terms version. The auth and legal
  // pages stay open, and so do Settings and Manage My Data: someone who does not accept can still export or
  // delete the account there
  const bypassRoutes = ['/login', '/register', '/reset-password', '/terms', '/terms-and-conditions', '/privacy', '/settings', '/dpdp'];
  const hasCurrentConsent = agreedToTerms && termsVersion === CURRENT_TERMS_VERSION;
  const open = Boolean(currentUser) && !consentPending && !hasCurrentConsent && !bypassRoutes.includes(location.pathname);

  // The page behind stays on screen, so focus moves into the dialog and Tab stays there. Escape does not close it
  const cardRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const card = cardRef.current;
    card.focus();
    const onKeyDown = (e) => keepTabInside(e, card);
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open) {
    return null;
  }

  async function handleAccept() {
    if (!agreed) return;
    try {
      setLoading(true);
      setError('');
      await acceptTerms(CURRENT_TERMS_VERSION);
    } catch (err) {
      logError('Failed to record terms agreement:', err);
      setError('Failed to record consent. Please try again.');
      setLoading(false);
    }
  }

  // Not held back while an accept is pending: offline, that write can wait for a long time
  async function handleSignOut() {
    try {
      setError('');
      await logout();
      navigate('/login');
    } catch (err) {
      logError('Failed to log out:', err);
      setError('Failed to sign out. Please try again.');
    }
  }

  return (
    <div className="terms-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="terms-modal-title">
      <div className="terms-modal-card" ref={cardRef} tabIndex={-1}>
        <h2 id="terms-modal-title" className="terms-modal-title">
          <i className="fas fa-shield-alt" aria-hidden="true"></i>
          <span>Updated Terms & Privacy Policy</span>
        </h2>
        
        <p className="terms-modal-desc">
          We have updated our terms and privacy disclosures in accordance with the Digital Personal Data Protection (DPDP) Act, 2023. Please review our updated policies and confirm your agreement to continue using BitHab.
        </p>

        <div className="terms-modal-links">
          <div className="terms-modal-links-title">Please Review:</div>
          <ul>
            <li>
              <a href="/terms" target="_blank" rel="noopener noreferrer">
                <i className="fas fa-file-contract" aria-hidden="true"></i>
                <span>Terms of Service (opens in new tab)</span>
              </a>
            </li>
            <li>
              <a href="/terms-and-conditions" target="_blank" rel="noopener noreferrer">
                <i className="fas fa-scale-balanced" aria-hidden="true"></i>
                <span>Terms and Conditions (opens in new tab)</span>
              </a>
            </li>
            <li>
              <a href="/privacy" target="_blank" rel="noopener noreferrer">
                <i className="fas fa-user-shield" aria-hidden="true"></i>
                <span>Privacy Policy (opens in new tab)</span>
              </a>
            </li>
          </ul>
        </div>

        {error && <div className="error-message" style={{ display: 'block', marginBottom: '1rem' }}>{error}</div>}

        <div className="terms-checkbox-group">
          <label className="terms-checkbox-label" htmlFor="modal-terms-checkbox">
            <input 
              type="checkbox" 
              id="modal-terms-checkbox"
              checked={agreed} 
              onChange={e => setAgreed(e.target.checked)} 
            />
            <span>
              I agree to the Terms of Service, Terms and Conditions, and Privacy Policy
            </span>
          </label>
        </div>

        <div className="terms-modal-actions">
          <button 
            type="button" 
            className="terms-modal-btn primary"
            id="terms-continue-btn"
            disabled={!agreed || loading}
            onClick={handleAccept}
          >
            {loading ? 'Saving...' : 'Continue'}
          </button>
        </div>

        <div className="terms-modal-exit">
          <p className="terms-modal-exit-title">Don't want to accept?</p>
          <div className="terms-modal-exit-options">
            <Link to="/dpdp" className="terms-modal-exit-option">Export my data</Link>
            <Link to="/settings" className="terms-modal-exit-option">Delete my account</Link>
            <button type="button" className="terms-modal-exit-option" onClick={handleSignOut}>Sign out</button>
          </div>
        </div>
      </div>
    </div>
  );
}
