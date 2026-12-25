import { reminderTime } from './reminders';

// The one localStorage item about alerts: { uid, seen: { occurrence: 0, or until when it is snoozed (ms) } }
export const ALERTS_STORAGE_KEY = 'bithab-reminder-alerts';
export const SNOOZE_MINUTES = 10;

const MINUTE = 60000;
const DAY = 24 * 60 * MINUTE;
const LATE_AFTER = 2 * MINUTE;
// Time for a visible tab to take an alert before a hidden one does
const HIDDEN_DELAY = 10000;

// Used while the browser refuses to store the item
let memory = null;
// Goes up when the records are cleared, so that a check in progress does not write them back
let generation = 0;

/** One time of one reminder. A repeat or an edit gives a new key, and so a new alert. */
export const occurrenceKey = ({ id, date, time }) => `${id}|${date}|${time}`;

function readSeen(uid) {
  let stored = memory;
  if (!stored) {
    try {
      stored = JSON.parse(window.localStorage.getItem(ALERTS_STORAGE_KEY));
    } catch {
      stored = null;
    }
  }
  return stored?.uid === uid && stored.seen && typeof stored.seen === 'object' ? { ...stored.seen } : {};
}

function writeSeen(uid, seen, now) {
  // By age only: this tab's list of reminders may be older than another tab's
  const kept = Object.entries(seen).filter(([key, snoozedUntil]) => {
    const [date, time] = key.split('|').slice(-2);
    return now - (snoozedUntil || reminderTime({ date, time }).getTime()) < 2 * DAY;
  });
  const item = { uid, seen: Object.fromEntries(kept) };
  try {
    window.localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(item));
    memory = null;
  } catch {
    memory = item;
  }
}

export function clearReminderAlerts() {
  generation += 1;
  memory = null;
  try {
    window.localStorage.removeItem(ALERTS_STORAGE_KEY);
  } catch {
    // Nothing could be stored either
  }
}

/** One tab at a time, where the browser can do that. */
function withLock(action) {
  return navigator.locks?.request
    ? navigator.locks.request(ALERTS_STORAGE_KEY, action)
    : Promise.resolve().then(action);
}

function findDue(reminders, seen, now) {
  return reminders.flatMap(reminder => {
    const key = occurrenceKey(reminder);
    const alerted = Object.hasOwn(seen, key);
    if (reminder.completed || (alerted && !seen[key])) return [];
    const dueAt = seen[key] || reminderTime(reminder).getTime();
    const age = now - dueAt;
    return age >= 0 && age <= DAY ? [{ key, reminder, age, late: age > LATE_AFTER }] : [];
  }).sort((a, b) => b.age - a.age);
}

/**
 * Takes the alerts that are due, so that no other tab and no reload shows them again, and returns them.
 *
 * - isCurrent(): false once the caller cannot show them any more; then nothing is taken
 * - hidden, openedAt: a hidden tab leaves them to a visible one, and takes them only when notify(alerts) tells the user
 */
export function claimAlerts({ uid, reminders, isCurrent, hidden, openedAt, notify }) {
  const startedIn = generation;
  // Most checks end here, without waiting for the other tabs
  if (findDue(reminders, readSeen(uid), Date.now()).length === 0) return Promise.resolve([]);

  return withLock(() => {
    if (!isCurrent() || startedIn !== generation) return [];
    const now = Date.now();
    const seen = readSeen(uid);
    let due = findDue(reminders, seen, now);
    if (hidden) {
      due = now - openedAt >= HIDDEN_DELAY ? due.filter(alert => alert.age >= HIDDEN_DELAY) : [];
    }
    if (due.length === 0) return [];
    const told = notify(due);
    if (hidden && !told) return [];
    due.forEach(({ key }) => { seen[key] = 0; });
    writeSeen(uid, seen, now);
    return due.map(({ key, late }) => ({ key, late }));
  });
}

export function snoozeAlert(uid, key) {
  const startedIn = generation;
  return withLock(() => {
    if (startedIn !== generation) return;
    const now = Date.now();
    writeSeen(uid, { ...readSeen(uid), [key]: now + SNOOZE_MINUTES * MINUTE }, now);
  });
}
