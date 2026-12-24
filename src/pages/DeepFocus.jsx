import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useFocus } from '../context/FocusContext';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { logError } from '../utils/reportError';

const isFullscreenActive = () => {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement ||
    document.msFullscreenElement
  );
};

const requestBrowserFullscreen = async () => {
  if (typeof document === 'undefined') return;
  try {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      await el.requestFullscreen();
    } else if (el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen();
    } else if (el.mozRequestFullScreen) {
      await el.mozRequestFullScreen();
    } else if (el.msRequestFullscreen) {
      await el.msRequestFullscreen();
    }
  } catch (err) {
    console.warn('Fullscreen entry failed or denied:', err);
  }
};

const exitBrowserFullscreen = async () => {
  if (typeof document === 'undefined') return;
  try {
    if (document.exitFullscreen) {
      await document.exitFullscreen();
    } else if (document.webkitExitFullscreen) {
      await document.webkitExitFullscreen();
    } else if (document.mozCancelFullScreen) {
      await document.mozCancelFullScreen();
    } else if (document.msExitFullscreen) {
      await document.msExitFullscreen();
    }
  } catch (err) {
    console.warn('Fullscreen exit failed:', err);
  }
};

export default function DeepFocus() {
  const { currentUser } = useAuth();

  // Fullscreen state
  const [isFullscreen, setIsFullscreen] = useState(() => isFullscreenActive());

  // Clock
  const [now, setNow] = useState(() => new Date());

  // Focus data, shared with the Focus page
  const {
    subjects, tasks, completedTasks, targetDuration,
    status: loadStatus, retry: retryLoad, saveTargetDuration, recordSession: writeSession
  } = useFocus();
  const { run, error: saveError, clearError } = useAsyncAction();

  // Duration target (minutes)
  const [targetHours, setTargetHours] = useState(0);
  const [targetMinutes, setTargetMinutes] = useState(25);
  const [targetDurationMinutes, setTargetDurationMinutes] = useState(25);

  // Timer states: 'idle' | 'running' | 'paused' | 'stopped'
  const [timerState, setTimerState] = useState('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [showCompleteDialog, setShowCompleteDialog] = useState(false);
  // Sessions whose save failed; kept so the user can retry instead of losing the time
  const [failedSessions, setFailedSessions] = useState([]);
  const [isRetrying, setIsRetrying] = useState(false);

  const sessionStartRef = useRef(null);
  const pausedAtRef = useRef(null);
  const timerIntervalRef = useRef(null);
  const targetDurationRef = useRef(25);

  // Show the stored target once it is read, and later changes while no session is under way
  const [seenTarget, setSeenTarget] = useState(null);
  if (timerState === 'idle' && targetDuration !== seenTarget) {
    setSeenTarget(targetDuration);
    if (targetDuration !== null) {
      setTargetDurationMinutes(targetDuration);
      setTargetHours(Math.floor(targetDuration / 60));
      setTargetMinutes(targetDuration % 60);
    }
  }

  // Keep targetDurationRef in sync
  useEffect(() => {
    targetDurationRef.current = targetDurationMinutes;
  }, [targetDurationMinutes]);

  // Current clock update
  useEffect(() => {
    const clockTimer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(clockTimer);
  }, []);

  // Write one session document. Throws when the write fails. endedAtMs keeps the original end time on a retry.
  const saveSession = useCallback(
    (durationMs, endedAtMs) => writeSession({ durationMs, endedAtMs, targetMinutes: targetDurationRef.current }),
    [writeSession]
  );

  // Record session to Firestore; a failed save is kept in state for a retry
  const recordSession = useCallback(async (durationMs) => {
    if (!currentUser || durationMs < 5000) return; // Ignore less than 5 seconds
    const endedAt = Date.now();
    try {
      await saveSession(durationMs, endedAt);
    } catch (err) {
      logError('Failed to record deep focus session:', err);
      setFailedSessions(prev => [...prev, { durationMs, endedAt }]);
    }
  }, [currentUser, saveSession]);

  const retryFailedSessions = useCallback(async () => {
    if (isRetrying) return;
    setIsRetrying(true);
    const stillFailed = [];
    for (const session of failedSessions) {
      try {
        await saveSession(session.durationMs, session.endedAt);
      } catch (err) {
        logError('Retry of deep focus session failed:', err);
        stillFailed.push(session);
      }
    }
    setFailedSessions(stillFailed);
    setIsRetrying(false);
  }, [failedSessions, isRetrying, saveSession]);

  // The unmount cleanup below must call the latest recordSession, not the one from the first render
  const recordSessionRef = useRef(recordSession);
  useEffect(() => {
    recordSessionRef.current = recordSession;
  }, [recordSession]);

  const stopTimer = useCallback((isAutoCompleted = false) => {
    if (!sessionStartRef.current) return;

    let finalDuration;
    if (pausedAtRef.current) {
      finalDuration = pausedAtRef.current - sessionStartRef.current;
    } else {
      finalDuration = Date.now() - sessionStartRef.current;
    }

    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }

    recordSession(finalDuration);

    if (isAutoCompleted) {
      setShowCompleteDialog(true);
    }

    sessionStartRef.current = null;
    pausedAtRef.current = null;
    setElapsedMs(0);
    setTimerState('idle');
  }, [recordSession]);

  const pauseTimer = useCallback(() => {
    if (!sessionStartRef.current || pausedAtRef.current) return;
    pausedAtRef.current = Date.now();
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setElapsedMs(pausedAtRef.current - sessionStartRef.current);
    setTimerState('paused');
  }, []);

  const startTimer = useCallback(() => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);

    if (!sessionStartRef.current) {
      // Starting fresh
      sessionStartRef.current = Date.now();
      pausedAtRef.current = null;
    } else if (pausedAtRef.current) {
      // Resuming from pause
      const pauseDuration = Date.now() - pausedAtRef.current;
      sessionStartRef.current += pauseDuration;
      pausedAtRef.current = null;
    }

    const onTick = () => {
      if (!sessionStartRef.current) return;
      const nowMs = Date.now();
      const currentElapsed = pausedAtRef.current
        ? pausedAtRef.current - sessionStartRef.current
        : nowMs - sessionStartRef.current;

      const targetMs = targetDurationRef.current * 60 * 1000;
      if (targetMs > 0 && currentElapsed >= targetMs) {
        stopTimer(true);
        return;
      }

      setElapsedMs(currentElapsed);
    };

    timerIntervalRef.current = setInterval(onTick, 250);
    setTimerState('running');
  }, [stopTimer]);

  const resetTimer = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    sessionStartRef.current = null;
    pausedAtRef.current = null;
    setElapsedMs(0);
    setTimerState('idle');
  }, []);

  // Cleanup on unmount: a running or paused session is recorded once (recordSession ignores less than 5 seconds)
  useEffect(() => {
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (sessionStartRef.current) {
        const duration = (pausedAtRef.current || Date.now()) - sessionStartRef.current;
        sessionStartRef.current = null;
        pausedAtRef.current = null;
        recordSessionRef.current(duration);
      }
    };
  }, []);

  // Ask the browser to confirm before the tab is closed or reloaded while the timer runs
  useEffect(() => {
    if (timerState !== 'running') return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [timerState]);

  // Keyboard shortcut (Spacebar start/pause, Esc exit)
  useEffect(() => {
    const handleKeyDown = (e) => {
      // A focused control does its own thing with Space: toggling here as well would press the key twice
      if (e.target.closest?.('button, a, input, textarea, select, [contenteditable]')) return;
      if (e.key === ' ') {
        e.preventDefault();
        if (timerState === 'running') {
          pauseTimer();
        } else {
          startTimer();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [timerState, pauseTimer, startTimer]);

  const wasFullscreenRef = useRef(isFullscreenActive());

  // Synchronize fullscreen state and enforce auto-pause if user exits
  useEffect(() => {
    const updateFullscreenState = () => {
      const active = isFullscreenActive();
      const previouslyActive = wasFullscreenRef.current;
      wasFullscreenRef.current = active;
      setIsFullscreen(active);

      // If user actively exited fullscreen while session was running, enforce pause
      if (previouslyActive && !active) {
        if (sessionStartRef.current && !pausedAtRef.current) {
          pauseTimer();
        }
      }
    };

    document.addEventListener('fullscreenchange', updateFullscreenState);
    document.addEventListener('webkitfullscreenchange', updateFullscreenState);
    document.addEventListener('mozfullscreenchange', updateFullscreenState);
    document.addEventListener('MSFullscreenChange', updateFullscreenState);

    updateFullscreenState();
    if (!isFullscreenActive()) {
      requestBrowserFullscreen();
    }

    return () => {
      document.removeEventListener('fullscreenchange', updateFullscreenState);
      document.removeEventListener('webkitfullscreenchange', updateFullscreenState);
      document.removeEventListener('mozfullscreenchange', updateFullscreenState);
      document.removeEventListener('MSFullscreenChange', updateFullscreenState);
    };
  }, [pauseTimer]);

  const handleExitDeepWork = async () => {
    if (isFullscreenActive()) {
      await exitBrowserFullscreen();
    }
  };

  const handleToggleFullscreen = async () => {
    if (isFullscreenActive()) {
      await exitBrowserFullscreen();
    } else {
      await requestBrowserFullscreen();
    }
  };

  // Primary action button (START / PAUSE / RESUME)
  const handlePrimaryAction = () => {
    if (timerState === 'idle' || timerState === 'stopped') {
      startTimer();
    } else if (timerState === 'running') {
      pauseTimer();
    } else if (timerState === 'paused') {
      startTimer();
    }
  };

  // Secondary action button (RESET / STOP)
  const handleSecondaryAction = () => {
    if (timerState === 'running') {
      stopTimer(false);
    } else {
      resetTimer();
    }
  };

  // Save Target
  const handleSaveTarget = async () => {
    const h = parseInt(targetHours) || 0;
    const m = parseInt(targetMinutes) || 0;
    let total = h * 60 + m;
    if (total <= 0) total = 25;

    setTargetDurationMinutes(total);
    setTargetHours(Math.floor(total / 60));
    setTargetMinutes(total % 60);

    await run(() => saveTargetDuration(total), 'Could not save your target time. Please try again.');
  };

  // Calculations
  const targetMs = targetDurationMinutes * 60 * 1000;
  const remainingMs = targetMs > 0 ? Math.max(0, targetMs - elapsedMs) : elapsedMs;
  const progress = targetMs > 0 ? Math.min((elapsedMs / targetMs) * 100, 100) : 0;

  // Format Timer String MM:SS
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const displayMinutes = Math.floor(totalSeconds / 60);
  const displaySeconds = totalSeconds % 60;
  const timerStr = `${String(displayMinutes).padStart(2, '0')}:${String(displaySeconds).padStart(2, '0')}`;

  // Current Time Display
  let currentHours = now.getHours();
  const ampm = currentHours >= 12 ? 'PM' : 'AM';
  currentHours = currentHours % 12 || 12;
  const currentHoursStr = String(currentHours).padStart(2, '0');
  const currentMinutesStr = String(now.getMinutes()).padStart(2, '0');

  // Incomplete tasks
  const incompleteTasks = tasks.filter(t => !completedTasks?.[t]);

  // Primary & Secondary button texts and icons
  let primaryIcon = '▶';
  let primaryText = 'START';
  let secondaryIcon = '↻';
  let secondaryText = 'RESET';
  let secondaryDisabled = true;

  if (timerState === 'running') {
    primaryIcon = '⏸';
    primaryText = 'PAUSE';
    secondaryIcon = '⏹';
    secondaryText = 'STOP';
    secondaryDisabled = false;
  } else if (timerState === 'paused') {
    primaryIcon = '▶';
    primaryText = 'RESUME';
    secondaryIcon = '↻';
    secondaryText = 'RESET';
    secondaryDisabled = false;
  } else if (timerState === 'stopped') {
    primaryIcon = '▶';
    primaryText = 'START';
    secondaryIcon = '↻';
    secondaryText = 'RESET';
    secondaryDisabled = false;
  }

  return (
    <div className="deep-work-mode" id="deep-work-mode">
      {/* Header with title and close button */}
      <div className="deep-work-header">
        <div className="deep-work-goal">
          <i className="fas fa-bullseye" aria-hidden="true"></i>
          <span>Deep Work Session</span>
        </div>
        <div className="deep-work-header-right">
          <button 
            className="deep-work-fullscreen-btn" 
            id="fullscreen-toggle-btn"
            onClick={handleToggleFullscreen}
            title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            aria-label={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
          >
            <i className={`fas fa-${isFullscreen ? 'compress' : 'expand'}`} aria-hidden="true"></i>
          </button>
          <Link 
            className="exit-deep-work" 
            to="/focus" 
            onClick={handleExitDeepWork}
            title="Back to Focus" 
            id="exit-deep-work" 
            aria-label="Exit deep focus"
          >
            <i className="fas fa-xmark" aria-hidden="true"></i>
          </Link>
        </div>
      </div>

      {(loadStatus === 'error' || saveError) && (
        <div style={{ position: 'fixed', top: '4.5rem', left: '50%', transform: 'translateX(-50%)', zIndex: 4400, maxWidth: '90%' }}>
          {loadStatus === 'error' && (
            <div className="lists-error-alert" role="alert">
              <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
              <span>Could not load your subjects and tasks.</span>
              <button type="button" className="lists-error-dismiss" onClick={retryLoad}>Retry</button>
            </div>
          )}
          {saveError && (
            <div className="lists-error-alert" role="alert">
              <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
              <span>{saveError}</span>
              <button type="button" className="lists-error-dismiss" onClick={clearError}>Dismiss</button>
            </div>
          )}
        </div>
      )}

      {failedSessions.length > 0 && (
        <div
          role="alert"
          style={{
            position: 'fixed', top: '1rem', left: '50%', transform: 'translateX(-50%)',
            zIndex: 4500, display: 'flex', alignItems: 'center', gap: '1rem',
            padding: '0.75rem 1rem', maxWidth: '90%',
            background: 'var(--surface-color)', color: 'var(--text-primary)',
            border: '1px solid var(--error-color)', borderRadius: 'var(--radius)'
          }}
        >
          <span>
            {failedSessions.length === 1
              ? 'Your last focus session could not be saved.'
              : `${failedSessions.length} focus sessions could not be saved.`}
          </span>
          <button
            type="button"
            id="retry-save-session"
            onClick={retryFailedSessions}
            disabled={isRetrying}
            style={{
              padding: '0.4rem 0.9rem', border: 'none', borderRadius: 'var(--radius)',
              background: 'var(--accent-primary)', color: 'var(--bg-primary)', cursor: 'pointer', fontWeight: 600
            }}
          >
            {isRetrying ? 'Retrying...' : 'Retry'}
          </button>
        </div>
      )}

      {/* Main content area */}
      <div className="deep-work-content">
        {/* Current Time Display */}
        <div className="deep-work-current-time">
          <div className="current-time-display">
            <span className="current-hours" id="current-hours">{currentHoursStr}</span>
            <span className="current-separator">:</span>
            <span className="current-minutes" id="current-minutes">{currentMinutesStr}</span>
            <span className="current-ampm" id="current-ampm">{ampm}</span>
          </div>
        </div>

        {/* Session Timer */}
        <div className="deep-work-timer" id="deep-timer">
          {timerStr}
        </div>

        {/* Progress Bar with Percentage */}
        <div className="deep-work-progress-container">
          <div className="progress-bar-wrapper">
            <div className="progress-bar">
              <div 
                className="progress-fill" 
                id="deep-progress-fill" 
                style={{ width: `${progress}%` }}
              ></div>
            </div>
            <div className="progress-percentage" id="deep-percentage">
              {Math.round(progress)}%
            </div>
          </div>
        </div>

        {/* Timer Controls */}
        <div className="deep-work-timer-controls">
          <button 
            className={`deep-work-control-btn ${timerState === 'running' ? 'pause-state' : 'start-state'}`} 
            id="deep-primary-btn"
            onClick={handlePrimaryAction}
          >
            <span className="btn-icon" aria-hidden="true">{primaryIcon}</span>
            <span className="btn-text">{primaryText}</span>
          </button>
          <button 
            className={`deep-work-control-btn ${timerState === 'running' ? 'stop-state' : 'reset-state'}`} 
            id="deep-secondary-btn"
            onClick={handleSecondaryAction}
            disabled={secondaryDisabled}
          >
            <span className="btn-icon" aria-hidden="true">{secondaryIcon}</span>
            <span className="btn-text">{secondaryText}</span>
          </button>
        </div>

        {/* Target Duration Settings */}
        <div className="deep-work-target">
          <div className="target-selector">
            <div className="target-label">Set Target Duration:</div>
            <div className="time-inputs">
              <label htmlFor="target-hours" className="visually-hidden">Target hours</label>
              <input 
                type="number" 
                id="target-hours" 
                className="time-input" 
                min="0" 
                max="23" 
                value={targetHours}
                onChange={e => setTargetHours(Math.max(0, parseInt(e.target.value) || 0))}
              />
              <span className="time-separator">h</span>
              <label htmlFor="target-minutes" className="visually-hidden">Target minutes</label>
              <input 
                type="number" 
                id="target-minutes" 
                className="time-input" 
                min="0" 
                max="59" 
                value={targetMinutes}
                onChange={e => setTargetMinutes(Math.max(0, parseInt(e.target.value) || 0))}
              />
              <span className="time-separator">m</span>
            </div>
            <button className="save-target-btn" id="save-target" onClick={handleSaveTarget}>SAVE</button>
          </div>
        </div>

        {/* Minimalistic Subjects and Tasks Display */}
        <div className="deep-work-subjects-tasks">
          <div className="deep-work-section subjects">
            <h4>
              <i className="fas fa-book-open" aria-hidden="true"></i>
              <span>Subjects</span>
            </h4>
            <ul className="deep-work-list" id="deep-subjects-list">
              {subjects.length > 0 ? (
                subjects.slice(0, 5).map((subject, i) => (
                  <li key={i}>
                    {subject}
                  </li>
                ))
              ) : (
                <li className="empty-notice">
                  Add subjects in focus mode
                </li>
              )}
            </ul>
          </div>
          <div className="deep-work-section tasks">
            <h4>
              <i className="fas fa-list-check" aria-hidden="true"></i>
              <span>Tasks</span>
            </h4>
            <ul className="deep-work-list" id="deep-tasks-list">
              {incompleteTasks.length > 0 ? (
                incompleteTasks.slice(0, 5).map((task, i) => (
                  <li key={i}>
                    {task}
                  </li>
                ))
              ) : (
                <li className="empty-notice">
                  Add tasks in focus mode
                </li>
              )}
            </ul>
          </div>
        </div>
      </div>

      {/* Completion Dialog */}
      {showCompleteDialog && (
        <div id="completion-dialog" className="session-complete">
          <div className="session-complete-icon">🎉</div>
          <div className="session-complete-title">
            Deep Work Session Completed!
          </div>
          <div className="session-complete-text">
            Great job staying focused.
          </div>
          <button 
            id="completion-ok-btn"
            className="session-complete-ok"
            onClick={() => setShowCompleteDialog(false)}
          >
            OK
          </button>
        </div>
      )}

      {/* Compulsory Fullscreen Enforcement Overlay */}
      {!isFullscreen && (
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
                onClick={handleExitDeepWork}
              >
                <span>Return to Focus</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
