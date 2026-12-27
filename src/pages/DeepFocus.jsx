import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useFocus } from '../context/FocusContext';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { logError } from '../utils/reportError';
import Modal from '../components/common/Modal';
import { useFullscreen } from '../hooks/useFullscreen';
import CurrentTime from '../components/focus/CurrentTime';
import TimerControls from '../components/focus/TimerControls';
import TargetDuration from '../components/focus/TargetDuration';
import SubjectsAndTasks from '../components/focus/SubjectsAndTasks';
import UnsavedSessions from '../components/focus/UnsavedSessions';
import FullscreenPrompt from '../components/focus/FullscreenPrompt';

export default function DeepFocus() {
  const { currentUser } = useAuth();

  // Focus data, shared with the Focus page
  const {
    subjects, tasks, completedTasks, targetDuration,
    status: loadStatus, retry: retryLoad, saveTargetDuration, recordSession: writeSession,
    sessionSubject, getSessionSubject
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

  // Write one session document. Throws when the write fails. endedAtMs keeps the original end time on a retry.
  const saveSession = useCallback(
    (durationMs, endedAtMs, subject) => writeSession({ durationMs, endedAtMs, subject, targetMinutes: targetDurationRef.current }),
    [writeSession]
  );

  // Record session to the database; a failed save is kept in state for a retry
  const recordSession = useCallback(async (durationMs) => {
    if (!currentUser || durationMs < 5000) return; // Ignore less than 5 seconds
    const endedAt = Date.now();
    const subject = getSessionSubject();
    try {
      await saveSession(durationMs, endedAt, subject);
    } catch (err) {
      logError('Failed to record deep focus session:', err);
      setFailedSessions(prev => [...prev, { durationMs, endedAt, subject }]);
    }
  }, [currentUser, saveSession, getSessionSubject]);

  const retryFailedSessions = useCallback(async () => {
    if (isRetrying) return;
    setIsRetrying(true);
    const stillFailed = [];
    for (const session of failedSessions) {
      try {
        await saveSession(session.durationMs, session.endedAt, session.subject);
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

  // Leaving fullscreen during a session pauses it. pauseTimer must stay the same function between renders.
  const { isFullscreen, canFullscreen, exitDeepWork, toggleFullscreen } = useFullscreen(pauseTimer);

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

  return (
    <div className="deep-work-mode" id="deep-work-mode">
      <h1 className="visually-hidden">Deep Focus</h1>
      {/* Header with title and close button */}
      <div className="deep-work-header">
        <div className="deep-work-goal">
          <i className="fas fa-bullseye" aria-hidden="true"></i>
          <span>Deep Work Session</span>
        </div>
        <div className="deep-work-header-right">
          {canFullscreen && (
            <button 
              className="deep-work-fullscreen-btn" 
              id="fullscreen-toggle-btn"
              onClick={toggleFullscreen}
              title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
              aria-label={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            >
              <i className={`fas fa-${isFullscreen ? 'compress' : 'expand'}`} aria-hidden="true"></i>
            </button>
          )}
          <Link 
            className="exit-deep-work" 
            to="/focus" 
            onClick={exitDeepWork}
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
        <UnsavedSessions count={failedSessions.length} isRetrying={isRetrying} onRetry={retryFailedSessions} />
      )}

      {/* Main content area */}
      <div className="deep-work-content">
        <CurrentTime />

        {/* Session Timer */}
        <div className="deep-work-timer" id="deep-timer">
          {timerStr}
        </div>

        {sessionSubject && (
          <p className="deep-work-session-subject">Counting toward {sessionSubject}</p>
        )}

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

        <TimerControls timerState={timerState} onPrimary={handlePrimaryAction} onSecondary={handleSecondaryAction} />

        <TargetDuration
          hours={targetHours}
          minutes={targetMinutes}
          onHoursChange={setTargetHours}
          onMinutesChange={setTargetMinutes}
          onSave={handleSaveTarget}
        />

        {/* Minimalistic Subjects and Tasks Display */}
        <SubjectsAndTasks subjects={subjects} tasks={tasks} completedTasks={completedTasks} />
      </div>

      {/* Completion Dialog */}
      {showCompleteDialog && (
        <Modal title="Deep Work Session Completed!" onClose={() => setShowCompleteDialog(false)}>
          <div id="completion-dialog" className="custom-modal-body">
            <div className="session-complete-icon" aria-hidden="true">🎉</div>
            <div className="session-complete-text">
              Great job staying focused.
            </div>
            <button 
              id="completion-ok-btn"
              className="session-complete-ok"
              onClick={() => setShowCompleteDialog(false)}
              autoFocus
            >
              OK
            </button>
          </div>
        </Modal>
      )}

      {/* Compulsory Fullscreen Enforcement Overlay, where the browser can do it */}
      {canFullscreen && !isFullscreen && <FullscreenPrompt onExit={exitDeepWork} />}
    </div>
  );
}
