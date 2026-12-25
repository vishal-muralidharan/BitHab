import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useFeatureFlags } from '../../context/FeatureFlagContext';
import { logError } from '../../utils/reportError';

export default function Header() {
  const { logout } = useAuth();
  const { isEnabled } = useFeatureFlags();
  const themeContext = useTheme();
  const isDarkMode = themeContext?.isDarkMode ?? false;
  const toggleDarkMode = themeContext?.toggleDarkMode ?? (() => {});
  const navigate = useNavigate();
  const location = useLocation();
  const isMoreActive = location.pathname === '/themes' || location.pathname === '/lists';
  const isFocusPage = location.pathname === '/focus';
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef(null);
  const moreButtonRef = useRef(null);

  // While the More menu is open, Escape and a press outside it close it
  useEffect(() => {
    if (!moreOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      // Focus on a link that is about to be hidden goes back to the button
      if (moreRef.current?.contains(document.activeElement)) moreButtonRef.current?.focus();
      setMoreOpen(false);
    };
    const onPointerDown = (event) => {
      if (!moreRef.current?.contains(event.target)) setMoreOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [moreOpen]);

  async function handleLogout() {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      logError('Failed to log out', error);
    }
  }

  return (
    <header className="header">
      <Link to="/" className="logo-link">
        <div className="logo">
          <img src="/assets/images/logo-transparent-light.png" alt="BitHab Logo" className="logo-light" />
          <img src="/assets/images/logo-transparent-dark.png" alt="BitHab Logo" className="logo-dark" />
        </div>
      </Link>

      {!isFocusPage && (
        <nav className="header-nav">
          <NavLink to="/activities" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>Activities</NavLink>
          {isEnabled('goals') && <NavLink to="/goals" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>Goals</NavLink>}
          {isEnabled('notes') && <NavLink to="/notes" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>Notes</NavLink>}
          {isEnabled('reminders') && <NavLink to="/reminders" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>Reminders</NavLink>}
          {isEnabled('focus') && <NavLink to="/focus" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>Focus</NavLink>}
          {(isEnabled('themes') || isEnabled('lists')) && (
            <div ref={moreRef} className={`more-dropdown ${moreOpen ? 'open' : ''}`}>
              <button
                type="button"
                ref={moreButtonRef}
                className={`more-btn nav-item ${isMoreActive ? 'active' : ''}`}
                aria-label="More options"
                aria-haspopup="true"
                aria-expanded={moreOpen}
                aria-controls="header-more-menu"
                onClick={() => setMoreOpen(open => !open)}
              >
                More
              </button>
              <div id="header-more-menu" className="more-dropdown-content">
                {isEnabled('themes') && <NavLink to="/themes" className={({ isActive }) => isActive ? 'active' : ''} onClick={() => setMoreOpen(false)}>Themes</NavLink>}
                {isEnabled('lists') && <NavLink to="/lists" className={({ isActive }) => isActive ? 'active' : ''} onClick={() => setMoreOpen(false)}>Lists</NavLink>}
              </div>
            </div>
          )}
        </nav>
      )}

      <div className="header-actions">
        {isFocusPage ? (
          <>
            {isEnabled('focusInsights') && (
              <button 
                className="header-btn theme-toggle-btn" 
                id="analytics-toggle"
                title="Insights" 
                aria-label="Insights"
                onClick={() => navigate('/analytics')}
              >
                <i className="fas fa-chart-bar" aria-hidden="true"></i>
              </button>
            )}
            {isEnabled('deepFocus') && (
              <button 
                className="header-btn theme-toggle-btn" 
                id="deep-work-toggle" 
                title="Deep Focus" 
                aria-label="Deep Focus"
                onClick={async () => {
                  try {
                    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
                      await document.documentElement.requestFullscreen();
                    }
                  } catch (err) {
                    console.warn('Fullscreen entry from Focus page was ignored or denied:', err);
                  }
                  navigate('/deep-focus');
                }}
              >
                <i className="fas fa-spa" aria-hidden="true"></i>
              </button>
            )}
          </>
        ) : (
          <>
            {isEnabled('search') && (
              <Link to="/search" className="header-btn theme-toggle-btn" title="Search" aria-label="Search">
                <i className="fas fa-search" aria-hidden="true"></i>
              </Link>
            )}
            <Link 
              to="/settings" 
              className="header-btn theme-toggle-btn" 
              id="settings-toggle" 
              title="Settings" 
              aria-label="Settings"
            >
              <i className="fas fa-cog" aria-hidden="true"></i>
            </Link>
            <button id="theme-toggle" className="header-btn theme-toggle-btn" aria-label="Toggle dark/light mode" onClick={toggleDarkMode}>
              <i className={`fas ${isDarkMode ? 'fa-sun' : 'fa-moon'}`}></i>
            </button>
            <button id="logout-btn" className="header-btn" aria-label="Logout" onClick={handleLogout}>Logout</button>
          </>
        )}
      </div>
    </header>
  );
}
