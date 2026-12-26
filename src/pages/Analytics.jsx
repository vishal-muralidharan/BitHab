import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useGoals } from '../context/GoalContext';
import { useFeatureFlags } from '../context/FeatureFlagContext';
import { collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useNow } from '../hooks/useNow';
import { logError } from '../utils/reportError';
import { formatLocalDateStr } from '../utils/date';

// Older sessions are not downloaded: the week, the month, the subjects and the streak come from these days
const WINDOW_DAYS = 90;

const WEEK_DAYS = [
  { label: 'M', name: 'Mon', dayOffset: 0 },
  { label: 'T', name: 'Tue', dayOffset: 1 },
  { label: 'W', name: 'Wed', dayOffset: 2 },
  { label: 'T', name: 'Thu', dayOffset: 3 },
  { label: 'F', name: 'Fri', dayOffset: 4 },
  { label: 'S', name: 'Sat', dayOffset: 5 },
  { label: 'S', name: 'Sun', dayOffset: 6 },
];

function daysBefore(date, count) {
  const day = new Date(date);
  day.setDate(day.getDate() - count);
  return day;
}

async function readSessions(sessionsQuery) {
  const snap = await getDocs(sessionsQuery);
  const sessions = [];
  snap.forEach(docSnap => {
    sessions.push({ id: docSnap.id, ...docSnap.data() });
  });
  return sessions;
}

/** What the page shows about focus sessions. `since` is the oldest day that was downloaded. */
function summarize({ sessions, longestEver, since }, todayStr) {
  // Midday, so that a daylight-saving change cannot move a date
  const today = new Date(`${todayStr}T12:00:00`);

  // Current week, Monday to Sunday
  const monday = daysBefore(today, (today.getDay() + 6) % 7);
  const weekChartData = WEEK_DAYS.map(def => {
    const dateStr = formatLocalDateStr(daysBefore(monday, -def.dayOffset));

    // Sum minutes for this date
    const daySessions = sessions.filter(s => s.date === dateStr);
    const minutes = daySessions.reduce((acc, s) => acc + (s.duration || 0), 0);

    return {
      label: def.label,
      name: def.name,
      date: dateStr,
      minutes
    };
  });

  const maxMinutesInWeek = Math.max(...weekChartData.map(d => d.minutes), 30); // at least 30m scale

  // Subject breakdown
  const subjectTotals = {};
  sessions.forEach(s => {
    if (s.subject) {
      subjectTotals[s.subject] = (subjectTotals[s.subject] || 0) + (s.duration || 0);
    }
  });
  const subjectEntries = Object.entries(subjectTotals).sort((a, b) => b[1] - a[1]);

  // Productivity Metrics
  // 1. Longest session, ever
  const longestSessionMinutes = sessions.reduce((max, s) => Math.max(max, s.duration || 0), longestEver);
  const longestSessionStr = longestSessionMinutes >= 60
    ? `${Math.floor(longestSessionMinutes / 60)}h ${longestSessionMinutes % 60}m`
    : `${longestSessionMinutes}m`;

  // 2. Focus Streak. It is only active if logged today or yesterday
  const dates = new Set(sessions.map(s => s.date));
  let day = dates.has(todayStr) ? today : daysBefore(today, 1);
  let streak = 0;
  while (dates.has(formatLocalDateStr(day))) {
    streak++;
    day = daysBefore(day, 1);
  }
  // Counted back past the oldest day that was read, so the real streak may be longer
  const streakStr = streak > 0 && formatLocalDateStr(day) < since
    ? `${streak}+ days`
    : `${streak} ${streak === 1 ? 'day' : 'days'}`;

  // 3. Total This Month
  const currentYearMonth = todayStr.slice(0, 7);
  const monthMinutes = sessions
    .filter(s => s.date && s.date.startsWith(currentYearMonth))
    .reduce((acc, s) => acc + (s.duration || 0), 0);
  const monthTotalStr = `${(monthMinutes / 60).toFixed(1)}h`;

  return { weekChartData, maxMinutesInWeek, subjectEntries, longestSessionStr, streakStr, monthTotalStr };
}

export default function Analytics() {
  const { isEnabled } = useFeatureFlags();
  const { currentUser } = useAuth();
  const { goals } = useGoals();

  const [loaded, setLoaded] = useState({ sessions: [], longestEver: 0, since: '' });
  // 'loading' | 'ready' | 'error': a failed query must not look like "no data yet"
  const [status, setStatus] = useState('loading');

  // Bumped by the Retry button to read the sessions again
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    async function loadSessions() {
      if (!currentUser) return;

      try {
        const sessionsRef = collection(db, 'users', currentUser.uid, 'focusSessions');
        const since = formatLocalDateStr(daysBefore(new Date(), WINDOW_DAYS - 1));
        // The recent sessions and the one longest ever, however long the history is
        const [recent, longest] = await Promise.all([
          readSessions(query(sessionsRef, where('date', '>=', since), orderBy('date'))),
          readSessions(query(sessionsRef, orderBy('duration', 'desc'), limit(1)))
        ]);
        setLoaded({ sessions: recent, longestEver: longest[0]?.duration || 0, since });
        setStatus('ready');
      } catch (err) {
        logError('Failed to load focus sessions for analytics:', err);
        setStatus('error');
      }
    }

    loadSessions();
  }, [currentUser, reloadKey]);

  const retryLoad = () => {
    setStatus('loading');
    setReloadKey(key => key + 1);
  };

  const todayStr = formatLocalDateStr(useNow());
  const {
    weekChartData, maxMinutesInWeek, subjectEntries, longestSessionStr, streakStr, monthTotalStr
  } = useMemo(() => summarize(loaded, todayStr), [loaded, todayStr]);

  // 4. Completion Rate
  let completionRate = 0;
  if (goals.length > 0) {
    const completedGoals = goals.filter(g => g.completed).length;
    completionRate = Math.round((completedGoals / goals.length) * 100);
  }

  return (
    <div className="focus-mode" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <h1 className="visually-hidden">Focus Analytics</h1>
      {/* Top Header */}
      <div className="focus-header">
        <Link to="/" className="logo-link focus-logo">
          <div className="logo">
            <img src="/assets/images/logo-transparent-light.png" alt="BitHab Logo" className="logo-light" />
            <img src="/assets/images/logo-transparent-dark.png" alt="BitHab Logo" className="logo-dark" />
          </div>
        </Link>
        <div>
          <Link className="deep-work-btn" to="/focus" title="Back to Focus">
            <i className="fas fa-arrow-left" aria-hidden="true"></i>
          </Link>
        </div>
      </div>

      {/* Main Focus Container */}
      <div className="focus-container" style={{ paddingTop: '90px', flex: 1 }}>
        <div className="analytics-bar" style={{ maxWidth: '900px', margin: '0 auto' }}>
          <div className="analytics-header">
            <h3>Focus Analytics</h3>
          </div>
          <div className="analytics-content" style={{ background: 'transparent', backdropFilter: 'none', border: 'none', borderRadius: 0, margin: 0, padding: 0, maxHeight: 'none' }}>
            {status === 'loading' && (
              <div className="no-data" role="status">Loading...</div>
            )}
            {status === 'error' && (
              <div className="lists-error-alert" role="alert">
                <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
                <span>Could not load your focus sessions. Your data is not lost.</span>
                <button type="button" className="lists-error-dismiss" onClick={retryLoad}>Retry</button>
              </div>
            )}
            {status === 'ready' && (
            <>
            {/* Week Chart */}
            <div className="analytics-section">
              <h4>This Week</h4>
              <div className="week-chart" id="week-chart">
                <div className="chart-bars">
                  {weekChartData.map((day, idx) => {
                    const heightPercent = Math.min(100, Math.round((day.minutes / maxMinutesInWeek) * 100));
                    return (
                      <div className="chart-day" data-day={day.name} key={idx}>
                        <span className="day-label">{day.label}</span>
                        <div className="bar-track">
                          <div className="bar" style={{ height: `${day.minutes > 0 ? Math.max(heightPercent, 8) : 0}%` }}></div>
                        </div>
                        <span className="time-label">{day.minutes}m</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Subject Breakdown */}
            <div className="analytics-section">
              <h4>Subject Breakdown (last {WINDOW_DAYS} days)</h4>
              <div className="subject-stats" id="subject-stats">
                {subjectEntries.length > 0 ? (
                  subjectEntries.map(([subject, minutes]) => (
                    <div className="subject-stat-item" key={subject}>
                      <span className="subject-name">{subject}</span>
                      <span className="subject-time">
                        {minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="no-data">No data available</div>
                )}
              </div>
            </div>

            {/* Goal Progress */}
            {isEnabled('goals') && (
              <div className="analytics-section">
                <h4>Goal Progress</h4>
                <div className="goal-progress" id="goal-progress">
                  {goals.length > 0 ? (
                    goals.map(goal => {
                      const totalSub = goal.subgoals?.length || 0;
                      const completedSub = goal.subgoals?.filter(s => s.completed)?.length || 0;
                      const percent = goal.completed ? 100 : (totalSub > 0 ? Math.round((completedSub / totalSub) * 100) : 0);
                      return (
                        <div className="goal-progress-item" key={goal.id}>
                          <div className="goal-name">{goal.name || goal.title}</div>
                          <div className="goal-progress-bar">
                            <div className="goal-progress-fill" style={{ width: `${percent}%` }}></div>
                          </div>
                          <div className="goal-stats">
                            <span>{percent}%</span>
                            <span>{totalSub > 0 ? `${completedSub}/${totalSub} subgoals` : (goal.completed ? 'Completed' : 'In progress')}</span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="no-data">No active goals</div>
                  )}
                </div>
              </div>
            )}

            {/* Productivity Metrics */}
            <div className="analytics-section">
              <h4>Productivity Metrics</h4>
              <div className="metrics-grid">
                <div className="metric-card">
                  <span className="metric-label">Longest Session</span>
                  <span className="metric-value" id="longest-session">{longestSessionStr}</span>
                </div>
                <div className="metric-card">
                  <span className="metric-label">Focus Streak</span>
                  <span className="metric-value" id="focus-streak">{streakStr}</span>
                </div>
                <div className="metric-card">
                  <span className="metric-label">Total This Month</span>
                  <span className="metric-value" id="month-total">{monthTotalStr}</span>
                </div>
                {isEnabled('goals') && (
                  <div className="metric-card">
                    <span className="metric-label">Completion Rate</span>
                    <span className="metric-value" id="completion-rate">{completionRate}%</span>
                  </div>
                )}
              </div>
            </div>
            </>
            )}

          </div>
        </div>
      </div>
    </div>
  );
}
