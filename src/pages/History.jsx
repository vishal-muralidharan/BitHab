import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useActivities } from '../context/ActivityContext';
import { useSchedule } from '../context/ScheduleContext';
import { useToday } from '../hooks/useToday';
import YearHeatmap from '../components/schedule/YearHeatmap';
import { habitTargets } from '../utils/schedule';
import { habitHistory, RATE_DAYS } from '../utils/streaks';
import '../assets/css/history.css';

const dayCount = (count) => `${count} ${count === 1 ? 'day' : 'days'}`;
const percent = (rate) => (rate === null ? '–' : `${rate}%`);

function Empty({ text, to, action }) {
  return (
    <div className="history-empty">
      <p>{text}</p>
      <Link className="schedule-link-btn" to={to}>{action}</Link>
    </div>
  );
}

function HabitHistories({ activities, schedules, logs, skipped }) {
  const today = useToday();
  const habits = useMemo(() => {
    const archivedIds = new Set(activities.filter(a => a.archivedAt).map(a => a.id));
    return habitTargets(activities)
      .map(target => ({
        ...target,
        archived: archivedIds.has(target.activityId),
        ...habitHistory({ target, schedules, logs, skipped, todayStr: today })
      }))
      .sort((a, b) => a.archived - b.archived);
  }, [activities, schedules, logs, skipped, today]);
  const [selectedId, setSelectedId] = useState(null);

  if (habits.length === 0) {
    return <Empty text="Add a habit to see its streak and history here." to="/activities" action="Add an activity" />;
  }
  if (habits.every(habit => habit.total === 0)) {
    return <Empty text="Nothing is logged yet. Log a habit on the dashboard to start a streak." to="/" action="Log a habit" />;
  }

  const selected = habits.find(habit => habit.id === selectedId) || habits[0];

  return (
    <>
      <ul className="history-habits" aria-label="Habits">
        {habits.map(habit => (
          <li key={habit.id}>
            <button
              type="button"
              className="history-habit"
              aria-pressed={habit.id === selected.id}
              onClick={() => setSelectedId(habit.id)}
            >
              <span className="history-habit-name">{habit.name}</span>
              <span className="history-habit-streak">{habit.archived ? 'Archived' : dayCount(habit.current)}</span>
            </button>
          </li>
        ))}
      </ul>

      <section className="history-detail" aria-labelledby="history-habit-title">
        <h2 id="history-habit-title">{selected.name}</h2>
        <dl className="history-stats">
          {/* An archived habit has no days to do, so only what it reached is shown */}
          {!selected.archived && <div><dt>Current streak</dt><dd data-testid="current-streak">{dayCount(selected.current)}</dd></div>}
          <div><dt>Best streak</dt><dd data-testid="best-streak">{dayCount(selected.best)}</dd></div>
          {!selected.archived && <div><dt>Last {RATE_DAYS} days</dt><dd data-testid="rate">{percent(selected.rate)}</dd></div>}
          <div><dt>Total</dt><dd data-testid="total">{dayCount(selected.total)}</dd></div>
        </dl>
        <YearHeatmap key={selected.id} name={selected.name} stateOf={selected.stateOf} today={today} />
        <p className="history-hint">
          With a schedule, only scheduled days count toward a streak. Without one, every day counts. Skipped days never break it.
        </p>
      </section>
    </>
  );
}

export default function History() {
  const { activities, status: activitiesStatus } = useActivities();
  const { schedules, logs, skipped, status: scheduleStatus } = useSchedule();
  const statuses = [activitiesStatus, scheduleStatus];

  return (
    <div className="management-column history-page">
      <div className="page-header">
        <h1>Streaks and History</h1>
        <Link className="history-back" to="/activities">
          <i className="fas fa-arrow-left" aria-hidden="true"></i> Activities
        </Link>
      </div>
      {statuses.includes('error') ? (
        <div className="lists-error-alert" role="alert">
          <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
          <span>Your history could not be loaded. Your data is not lost.</span>
          <button type="button" className="lists-error-dismiss" onClick={() => window.location.reload()}>Reload</button>
        </div>
      ) : statuses.includes('loading') ? (
        <p role="status">Loading your history...</p>
      ) : (
        <HabitHistories activities={activities} schedules={schedules} logs={logs} skipped={skipped} />
      )}
    </div>
  );
}
