import { MAX_PATTERN_DAYS } from '../../context/ScheduleContext';

const MONTH_DATES = Array.from({ length: 31 }, (_, idx) => idx + 1);

export default function PatternModal({
  effectiveTargetName,
  weekdayLabels,
  patternDraft,
  setPatternDraft,
  toggleDraftWeekday,
  toggleDraftMonthDay,
  isPastPatternLimit,
  isPatternValid,
  activePattern,
  handleApplyPattern,
  handleClearPattern,
  onClose
}) {
  return (
    <div
      className="custom-modal-overlay show"
      role="dialog"
      aria-modal="true"
      aria-label={`Schedule Pattern for ${effectiveTargetName}`}
      onClick={onClose}
    >
      <div className="custom-modal schedule-modal" onClick={e => e.stopPropagation()}>
        <div className="custom-modal-header">
          <h3 className="custom-modal-title">Schedule Pattern — {effectiveTargetName}</h3>
          <button
            type="button"
            className="schedule-modal-close-btn"
            aria-label="Close schedule pattern modal"
            onClick={onClose}
          >
            <i className="fas fa-times" aria-hidden="true"></i>
          </button>
        </div>

        <form onSubmit={handleApplyPattern}>
          <div className="custom-modal-body schedule-modal-body">
            <div className="pattern-type-selector" role="group" aria-label="Pattern frequency">
              {[
                { value: 'weekly', label: 'Weekly' },
                { value: 'monthly', label: 'Monthly' },
                { value: 'interval', label: 'Every N Days' }
              ].map(option => (
                <button
                  type="button"
                  key={option.value}
                  className={`pattern-type-btn ${patternDraft.type === option.value ? 'active' : ''}`}
                  aria-pressed={patternDraft.type === option.value}
                  onClick={() => setPatternDraft(prev => ({ ...prev, type: option.value }))}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {patternDraft.type === 'weekly' && (
              <div className="pattern-details">
                <span className="pattern-field-label">Select days of the week:</span>
                <div className="day-selector">
                  {weekdayLabels.map((label, dayIdx) => {
                    const selected = patternDraft.weekdays.includes(dayIdx);
                    return (
                      <button
                        type="button"
                        key={label}
                        className={`day-pill-btn ${selected ? 'active' : ''}`}
                        aria-pressed={selected}
                        onClick={() => toggleDraftWeekday(dayIdx)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {patternDraft.type === 'monthly' && (
              <div className="pattern-details">
                <span className="pattern-field-label">Select dates of the month:</span>
                <div className="date-selector">
                  {MONTH_DATES.map(dayNum => {
                    const selected = patternDraft.monthDays.includes(dayNum);
                    return (
                      <button
                        type="button"
                        key={dayNum}
                        className={`date-option-btn ${selected ? 'selected' : ''}`}
                        aria-pressed={selected}
                        onClick={() => toggleDraftMonthDay(dayNum)}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>
                <label className="pattern-field-label" htmlFor="pattern-last-day">
                  <input
                    id="pattern-last-day"
                    type="checkbox"
                    checked={patternDraft.useLastDay}
                    onChange={e => setPatternDraft(prev => ({ ...prev, useLastDay: e.target.checked }))}
                  />{' '}
                  In shorter months, use the last day
                </label>
              </div>
            )}

            {patternDraft.type === 'interval' && (
              <div className="pattern-details">
                <label className="pattern-field-label" htmlFor="pattern-interval-input">
                  Repeat every N days:
                </label>
                <input
                  id="pattern-interval-input"
                  type="number"
                  min="1"
                  max="365"
                  className="pattern-input"
                  aria-label="Repeat every N days"
                  value={patternDraft.everyDays}
                  onChange={e =>
                    setPatternDraft(prev => ({ ...prev, everyDays: Math.max(1, parseInt(e.target.value, 10) || 1) }))
                  }
                />
              </div>
            )}

            <div className="pattern-date-range">
              <div className="pattern-date-field">
                <label className="pattern-field-label" htmlFor="pattern-start-date">
                  Start date
                </label>
                <input
                  id="pattern-start-date"
                  type="date"
                  className="pattern-input"
                  aria-label="Start date"
                  value={patternDraft.startDate}
                  onChange={e => setPatternDraft(prev => ({ ...prev, startDate: e.target.value }))}
                />
              </div>
              <div className="pattern-date-field">
                <label className="pattern-field-label" htmlFor="pattern-end-date">
                  End date
                </label>
                <input
                  id="pattern-end-date"
                  type="date"
                  className="pattern-input"
                  aria-label="End date"
                  value={patternDraft.endDate}
                  onChange={e => setPatternDraft(prev => ({ ...prev, endDate: e.target.value }))}
                />
              </div>
            </div>
            {isPastPatternLimit() && (
              <p className="pattern-field-label" role="status">
                Only the first {MAX_PATTERN_DAYS} days after the start date are scheduled.
              </p>
            )}
          </div>

          <div className="custom-modal-footer">
            {activePattern && (
              <button
                type="button"
                className="custom-modal-btn custom-modal-btn-danger"
                onClick={handleClearPattern}
              >
                Clear Pattern
              </button>
            )}
            <button
              type="button"
              className="custom-modal-btn custom-modal-btn-secondary"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="custom-modal-btn custom-modal-btn-primary"
              disabled={!isPatternValid()}
            >
              Apply Pattern
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
