/** The hours and minutes a session counts down from. */
export default function TargetDuration({ hours, minutes, onHoursChange, onMinutesChange, onSave }) {
  return (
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
            value={hours}
            onChange={e => onHoursChange(Math.max(0, parseInt(e.target.value) || 0))}
          />
          <span className="time-separator">h</span>
          <label htmlFor="target-minutes" className="visually-hidden">Target minutes</label>
          <input 
            type="number" 
            id="target-minutes" 
            className="time-input" 
            min="0" 
            max="59" 
            value={minutes}
            onChange={e => onMinutesChange(Math.max(0, parseInt(e.target.value) || 0))}
          />
          <span className="time-separator">m</span>
        </div>
        <button className="save-target-btn" id="save-target" onClick={onSave}>SAVE</button>
      </div>
    </div>
  );
}
