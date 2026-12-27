/** Start, pause and resume, next to stop and reset. */
export default function TimerControls({ timerState, onPrimary, onSecondary }) {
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
    <div className="deep-work-timer-controls">
      <button 
        className={`deep-work-control-btn ${timerState === 'running' ? 'pause-state' : 'start-state'}`} 
        id="deep-primary-btn"
        onClick={onPrimary}
      >
        <span className="btn-icon" aria-hidden="true">{primaryIcon}</span>
        <span className="btn-text">{primaryText}</span>
      </button>
      <button 
        className={`deep-work-control-btn ${timerState === 'running' ? 'stop-state' : 'reset-state'}`} 
        id="deep-secondary-btn"
        onClick={onSecondary}
        disabled={secondaryDisabled}
      >
        <span className="btn-icon" aria-hidden="true">{secondaryIcon}</span>
        <span className="btn-text">{secondaryText}</span>
      </button>
    </div>
  );
}
