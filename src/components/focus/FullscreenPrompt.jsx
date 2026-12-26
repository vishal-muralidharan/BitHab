import { Link } from 'react-router-dom';
import { requestBrowserFullscreen } from '../../utils/fullscreen';

/** Covers Deep Focus until the browser is in fullscreen. */
export default function FullscreenPrompt({ onExit }) {
  return (
    <div className="fullscreen-enforcement-backdrop" id="fullscreen-prompt">
      <div className="fullscreen-enforcement-card">
        <div className="fullscreen-icon-badge">
          <i className="fas fa-expand" aria-hidden="true"></i>
        </div>
        <h2 className="fullscreen-title">Fullscreen Mode Required</h2>
        <p className="fullscreen-desc">
          Deep Focus requires full screen mode to maintain an uninterrupted, distraction-free environment.
        </p>
        <div className="fullscreen-actions">
          <button 
            className="fullscreen-primary-btn" 
            id="enter-fullscreen-btn" 
            onClick={requestBrowserFullscreen}
          >
            <i className="fas fa-expand" aria-hidden="true"></i>
            <span>Enter Fullscreen</span>
          </button>
          <Link 
            className="fullscreen-secondary-btn" 
            to="/focus" 
            id="skip-fullscreen-btn" 
            onClick={onExit}
          >
            <span>Return to Focus</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
