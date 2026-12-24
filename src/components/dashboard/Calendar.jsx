import { useMemo } from 'react';
import { formatLocalDateStr } from '../../utils/date';

/** The dots of one day: logged, scheduled or missed, for every activity or only the chosen one. */
function dotsForDate(dateStr, { activities, selectedActivityId, schedules, logs, skipped, todayStr }) {
  const loggedIds = new Set(logs[dateStr] || []);
  const scheduledIds = new Set(schedules[dateStr] || []);
  const skippedIds = new Set(skipped[dateStr] || []);
  if (loggedIds.size === 0 && scheduledIds.size === 0) return [];

  const dots = [];
  const activitiesToConsider = selectedActivityId
    ? activities.filter(a => a.id === selectedActivityId)
    : activities;

  activitiesToConsider.forEach(activity => {
    if (activity.subActivities && activity.subActivities.length > 0) {
      let anySubLogged = false;
      activity.subActivities.forEach(sub => {
        const color = sub.color || 'var(--accent-primary)';
        if (loggedIds.has(sub.id)) {
          anySubLogged = true;
          dots.push({ color, variant: 'logged' });
        } else if (scheduledIds.has(sub.id) && !skippedIds.has(sub.id)) {
          dots.push({ color, variant: dateStr < todayStr ? 'missed' : 'scheduled' });
        }
      });

      if (
        scheduledIds.has(activity.id) &&
        !skippedIds.has(activity.id) &&
        !loggedIds.has(activity.id) &&
        !anySubLogged
      ) {
        dots.push({
          color: 'var(--accent-primary)',
          variant: dateStr < todayStr ? 'missed' : 'scheduled'
        });
      }
    } else if (loggedIds.has(activity.id)) {
      dots.push({ color: 'var(--accent-primary)', variant: 'logged' });
    } else if (scheduledIds.has(activity.id) && !skippedIds.has(activity.id)) {
      dots.push({
        color: 'var(--accent-primary)',
        variant: dateStr < todayStr ? 'missed' : 'scheduled'
      });
    }
  });
  return dots;
}

/**
 * The month grid of the Dashboard, with a dot for each scheduled, missed or logged activity of a day.
 */
export default function Calendar({
  date,
  selectedDateStr,
  selectedActivityId,
  calendarRef,
  activities,
  schedules,
  logs,
  skipped,
  onSelect,
  onPrev,
  onNext,
  onOpenPicker
}) {
  const todayStr = formatLocalDateStr();

  // Worked out once per change of the data, not for each of the 42 cells on every render
  const year = date.getFullYear();
  const month = date.getMonth();
  const dotsByDate = useMemo(() => {
    const data = { activities, selectedActivityId, schedules, logs, skipped, todayStr };
    // Only the 6 weeks on screen, however much history there is
    const start = 1 - new Date(year, month, 1).getDay();
    return new Map(Array.from({ length: 42 }, (_, i) => {
      const dateStr = formatLocalDateStr(new Date(year, month, start + i));
      return [dateStr, dotsForDate(dateStr, data)];
    }));
  }, [year, month, activities, selectedActivityId, schedules, logs, skipped, todayStr]);

  const getDotsForDate = (dateStr) => {
    const dots = dotsByDate.get(dateStr);
    if (!dots || dots.length === 0) return null;

    return (
      <div className="calendar-dots">
        {dots.slice(0, 4).map((dot, idx) => (
          <span
            key={idx}
            className={`calendar-dot ${dot.variant === 'logged' ? '' : `${dot.variant}-dot`}`}
            style={
              dot.variant === 'logged'
                ? { backgroundColor: dot.color }
                : (dot.variant === 'scheduled' ? { borderColor: dot.color } : undefined)
            }
          ></span>
        ))}
      </div>
    );
  };

  const monthName = date.toLocaleString('default', { month: 'long' });

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthLastDate = new Date(year, month, 0);
  const prevMonthDays = prevMonthLastDate.getDate();

  const cells = [];

  // Weekdays
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weekdayHeaders = weekdays.map(day => (
    <div key={`weekday-${day}`} className="weekday">{day}</div>
  ));

  const formatDayLabel = (d) => d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  // Previous month days
  for (let i = firstDay; i > 0; i--) {
    const day = prevMonthDays - i + 1;
    const prevDate = new Date(year, month - 1, day);
    const dateStr = formatLocalDateStr(prevDate);
    cells.push(
      <button
        type="button"
        key={`prev-${day}`}
        className="calendar-day other-month"
        aria-label={formatDayLabel(prevDate)}
        aria-pressed={dateStr === selectedDateStr}
        onClick={() => onSelect(dateStr)}
      >
        <span className="calendar-date-num">{day}</span>
        {getDotsForDate(dateStr)}
      </button>
    );
  }

  // Current month days
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = formatLocalDateStr(new Date(year, month, day));
    const isToday = dateStr === todayStr;
    const isSelected = selectedDateStr && dateStr === selectedDateStr;

    let dayClasses = 'calendar-day';
    if (isToday) dayClasses += ' today';
    if (isSelected) dayClasses += ' selected';

    cells.push(
      <button
        type="button"
        key={`curr-${day}`}
        className={dayClasses}
        aria-label={formatDayLabel(new Date(year, month, day))}
        aria-pressed={Boolean(isSelected)}
        aria-current={isToday ? 'date' : undefined}
        onClick={() => onSelect(dateStr)}
      >
        <span className="calendar-date-num">{day}</span>
        {getDotsForDate(dateStr)}
      </button>
    );
  }

  // Next month days
  const totalCells = 42;
  const remainingCells = totalCells - (firstDay + daysInMonth);
  for (let i = 1; i <= remainingCells; i++) {
    const nextDate = new Date(year, month + 1, i);
    const dateStr = formatLocalDateStr(nextDate);
    cells.push(
      <button
        type="button"
        key={`next-${i}`}
        className="calendar-day other-month"
        aria-label={formatDayLabel(nextDate)}
        aria-pressed={dateStr === selectedDateStr}
        onClick={() => onSelect(dateStr)}
      >
        <span className="calendar-date-num">{i}</span>
        {getDotsForDate(dateStr)}
      </button>
    );
  }

  const selectedActivity = activities.find(a => a.id === selectedActivityId);
  const currentActivityTitle = selectedActivity 
    ? selectedActivity.name 
    : (activities.length > 0 ? activities[0].name : 'All Activities');

  return (
    <section className="calendar-view" id="calendar-view" ref={calendarRef}>
      <div className="calendar-header">
        <button id="prev-month" className="calendar-nav-btn" onClick={onPrev} aria-label="Previous month">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M10 12L6 8l4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        <div 
          className="calendar-title-container clickable" 
          title="Click to choose other months and activities"
          style={{ cursor: 'pointer', position: 'relative' }}
        >
          <h2 className="calendar-title" id="calendar-title">
            <button type="button" className="calendar-title-btn" onClick={onOpenPicker} aria-haspopup="dialog">
              {currentActivityTitle}
            </button>
          </h2>
          <span className="calendar-subtitle" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: '500' }}>
            {monthName} {year}
          </span>
        </div>
        <button id="next-month" className="calendar-nav-btn" onClick={onNext} aria-label="Next month">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
      </div>
      <div className="calendar-grid" id="calendar-grid">
        {weekdayHeaders}
        {cells}
      </div>
    </section>
  );
}
