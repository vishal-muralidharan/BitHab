import { WEEKDAY_LABELS } from '../../utils/patternDraft';

/** One month of the selected activity. `getDateState` says how each date is marked. */
export default function ScheduleCalendar({ currentDate, todayStr, getDateState, onDayClick, onPrevMonth, onNextMonth }) {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();

  const headers = WEEKDAY_LABELS.map(day => (
    <div key={`header-${day}`} className="calendar-weekday">
      {day}
    </div>
  ));

  const leadingEmpties = Array.from({ length: firstDay }, (_, idx) => (
    <div key={`empty-${idx}`} className="calendar-day empty" aria-hidden="true"></div>
  ));

  const days = Array.from({ length: daysInMonth }, (_, idx) => idx + 1).map(dayNum => {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    const isToday = dateStr === todayStr;
    const state = getDateState(dateStr);

    return (
      <button
        type="button"
        key={`day-${dayNum}`}
        className={`calendar-day ${state.isScheduled ? 'scheduled' : ''} ${isToday ? 'today' : ''} ${state.isLogged ? 'completed' : ''} ${state.isSkipped ? 'skipped' : ''}`}
        aria-label={`${dateStr}, ${state.label}`}
        onClick={() => onDayClick(dayNum)}
      >
        <span className="day-number">{dayNum}</span>
        {state.dotVariant && (
          <span className={`status-indicator-dot ${state.dotVariant}`} aria-hidden="true"></span>
        )}
      </button>
    );
  });

  return (
    <div>
      <div className="calendar-header">
        <button
          type="button"
          onClick={onPrevMonth}
          className="calendar-nav-btn"
          aria-label="Previous month"
        >
          <i className="fas fa-chevron-left" aria-hidden="true"></i>
        </button>
        <h2>
          {currentDate.toLocaleDateString('default', { month: 'long', year: 'numeric' })}
        </h2>
        <button
          type="button"
          onClick={onNextMonth}
          className="calendar-nav-btn"
          aria-label="Next month"
        >
          <i className="fas fa-chevron-right" aria-hidden="true"></i>
        </button>
      </div>

      <div className="calendar-grid">
        {headers}
        {leadingEmpties}
        {days}
      </div>

      <div className="schedule-legend">
        <span className="legend-item">
          <span className="status-indicator-dot completed" aria-hidden="true"></span>
          Completed
        </span>
        <span className="legend-item">
          <span className="status-indicator-dot missed" aria-hidden="true"></span>
          Missed
        </span>
        <span className="legend-item">
          <span className="status-indicator-dot planned" aria-hidden="true"></span>
          Planned
        </span>
        <span className="legend-item">
          <span className="status-indicator-dot skipped" aria-hidden="true"></span>
          Skipped
        </span>
      </div>
    </div>
  );
}
