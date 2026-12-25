import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useReminders } from '../../context/ReminderContext';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { formatReminderWhen } from '../../utils/date';
import { logError } from '../../utils/reportError';
import { claimAlerts, occurrenceKey, snoozeAlert, SNOOZE_MINUTES } from '../../utils/reminderAlerts';
import { closeNotifications, showNotification } from '../../utils/notifications';

const CHECK_EVERY_MS = 15000;
const MISSED_SHOWN = 3;

const missedTitle = (count) => (count === 1 ? 'You missed a reminder' : `You missed ${count} reminders`);

// Only when BitHab is not in front: otherwise the alert on the page is enough
function notifyOutside(due) {
  if (!document.hidden && document.hasFocus()) return false;
  const missed = due.filter(alert => alert.late);
  const results = due
    .filter(alert => !alert.late)
    .map(({ key, reminder }) => showNotification(key, reminder.text, formatReminderWhen(reminder.date, reminder.time)));
  if (missed.length > 0) {
    results.push(showNotification('missed', missedTitle(missed.length), missed.map(({ reminder }) => reminder.text).join(', ')));
  }
  return results.every(Boolean);
}

/** Shows reminders when they are due, on every page, while BitHab is open. It never takes the focus. */
export default function ReminderAlerts() {
  const { currentUser } = useAuth();
  const { reminders, status, completeReminder } = useReminders();
  const { run, error, clearError } = useAsyncAction();
  const [openedAt] = useState(() => Date.now());
  const [alerts, setAlerts] = useState([]);
  const uid = currentUser?.uid;

  useEffect(() => {
    if (!uid || status !== 'ready') return undefined;
    let current = true;
    const check = async () => {
      try {
        const claimed = await claimAlerts({
          uid, reminders, isCurrent: () => current, hidden: document.hidden, openedAt, notify: notifyOutside
        });
        if (claimed.length > 0) {
          const keys = new Set(claimed.map(alert => alert.key));
          setAlerts(prev => [...prev.filter(alert => !keys.has(alert.key)), ...claimed]);
        }
      } catch (err) {
        logError('Could not check for due reminders:', err);
      }
    };
    check();
    const id = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      current = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, [uid, status, reminders, openedAt]);

  // Signed out: nothing of this account stays on the screen
  useEffect(() => () => closeNotifications(), [uid]);

  // From the reminders as they are now, so one that is done, moved or deleted anywhere is gone here too
  const open = new Map(reminders.filter(r => !r.completed).map(r => [occurrenceKey(r), r]));
  const active = alerts.filter(alert => open.has(alert.key));
  const missed = active.filter(alert => alert.late);
  const due = active.filter(alert => !alert.late);
  if (active.length === 0) return null;

  const dismiss = (dismissed) => {
    const keys = new Set(dismissed.map(alert => alert.key));
    clearError();
    setAlerts(prev => prev.filter(alert => !keys.has(alert.key)));
    keys.forEach(key => closeNotifications(key));
  };
  const dismissMissed = () => {
    dismiss(missed);
    closeNotifications('missed');
  };

  const [first] = due;
  const reminder = first && open.get(first.key);

  return (
    <div className="reminder-alerts">
      {missed.length > 0 && (
        <section className="reminder-alert" role="alert" aria-label={missedTitle(missed.length)}>
          <strong>{missedTitle(missed.length)}</strong>
          <ul>
            {missed.slice(0, MISSED_SHOWN).map(({ key }) => <li key={key}>{open.get(key).text}</li>)}
            {missed.length > MISSED_SHOWN && <li>and {missed.length - MISSED_SHOWN} more</li>}
          </ul>
          <div className="reminder-alert-actions">
            <Link to="/reminders" onClick={dismissMissed}>See reminders</Link>
            <button type="button" onClick={dismissMissed}>Dismiss</button>
          </div>
        </section>
      )}
      {reminder && (
        <section key={first.key} className="reminder-alert" role="alert" aria-label="Reminder">
          <strong>{reminder.text}</strong>
          <span>
            {formatReminderWhen(reminder.date, reminder.time)}
            {due.length > 1 && ` · ${due.length - 1} more`}
          </span>
          {error && (
            <span className="reminder-alert-error">
              <i className="fas fa-exclamation-circle" aria-hidden="true"></i> {error}
            </span>
          )}
          <div className="reminder-alert-actions">
            <button
              type="button"
              className="primary"
              onClick={() => {
                closeNotifications(first.key);
                run(() => completeReminder(reminder), 'Could not update the reminder. Please try again.');
              }}
            >
              Done
            </button>
            <button
              type="button"
              onClick={() => {
                dismiss([first]);
                snoozeAlert(uid, first.key);
              }}
            >
              Snooze {SNOOZE_MINUTES} min
            </button>
            <button type="button" onClick={() => dismiss([first])}>Dismiss</button>
          </div>
        </section>
      )}
    </div>
  );
}
