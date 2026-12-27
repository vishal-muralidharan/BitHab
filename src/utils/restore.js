import { parseLocalDateStr } from './date';
import { estimateBytes, MAX_WRITE_BYTES } from './docSize';
import { mergeNotes, noteKey, notesOf, readCopy, textId, toStored } from './notes';
import { sanitizeRepeat } from './reminders';
import { sanitizeDateMap, sanitizePatternEntry } from './schedule';

/** An export of years of use is well below this. It keeps a wrong file from freezing the page. */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** The message is written for the user. */
export class RestoreError extends Error {
  constructor(message) {
    super(message);
    this.name = 'RestoreError';
    this.code = 'restore';
  }
}

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Boolean(parseLocalDateStr(value));

// Section, whether it is a list or a map. A file from an older version can lack some of them.
const SECTIONS = [
  ['activities', 'list'], ['goals', 'list'], ['reminders', 'list'], ['lists', 'list'],
  ['schedules', 'map'], ['schedule_skipped', 'map'], ['schedule_patterns', 'map'],
  ['logs', 'map'], ['notes', 'map'], ['focus_data', 'map'], ['focus_logs', 'list'], ['focus_sessions', 'list']
];

/** Reads a chosen file. Throws a RestoreError when it is too large, not an export, or damaged. */
export async function readExportFile(file) {
  if (file.size > MAX_FILE_BYTES) {
    throw new RestoreError('This file is too large to be a BitHab export.');
  }
  return readExport(await file.text());
}

/** Reads the text of an export file. Throws a RestoreError when it is not one, or is damaged. */
export function readExport(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new RestoreError('This file cannot be read. It is not a BitHab export, or it is damaged.');
  }
  if (!isObject(file) || !isText(file.user_id) || !isText(file.exported_at) || !isObject(file.profile)) {
    throw new RestoreError('This is not a BitHab export. Choose a file that you downloaded with "Download My Data".');
  }
  SECTIONS.forEach(([name, kind]) => {
    const value = file[name];
    if (value !== undefined && value !== null && !(kind === 'list' ? Array.isArray(value) : isObject(value))) {
      throw new RestoreError(`This file is damaged: its "${name}" part cannot be read.`);
    }
  });
  return file;
}

// Items as the app stores them. Anything else in the file is left out, and an unusable item becomes null.

const idOf = (item) => {
  if (isText(item.id) && item.id.length <= 200) return item.id;
  if (Number.isFinite(item.id)) return item.id;
  // The same item gets the same id every time, so a second restore finds it
  return `restored_${textId(JSON.stringify(item))}`;
};
// Milliseconds, a date object of an older export or a date text
function timeOf(value) {
  if (Number.isFinite(value)) return value;
  if (Number.isFinite(value?.seconds)) return value.seconds * 1000;
  return Date.parse(typeof value === 'string' ? value : '') || Date.now();
}
const cleanList = (items, clean) => (Array.isArray(items) ? items.filter(isObject).map(clean).filter(Boolean) : []);

const cleanSubActivity = (sub) => isText(sub.name) && {
  id: idOf(sub),
  name: sub.name,
  color: /^#[0-9a-f]{3,8}$/i.test(sub.color) ? sub.color : '#3B82F6'
};
const cleanActivity = (activity) => isText(activity.name) && {
  id: idOf(activity),
  name: activity.name,
  createdAt: timeOf(activity.createdAt),
  subActivities: cleanList(activity.subActivities, cleanSubActivity),
  ...(Number.isFinite(activity.archivedAt) && { archivedAt: activity.archivedAt })
};

const cleanSubgoal = (sub) => isText(sub.name) && {
  id: idOf(sub), name: sub.name, completed: Boolean(sub.completed), createdAt: timeOf(sub.createdAt)
};
function cleanGoal(goal) {
  const name = [goal.name, goal.title].find(isText);
  const counted = Number.isFinite(goal.current) && Number.isFinite(goal.target);
  return name && {
    id: idOf(goal),
    name,
    title: isText(goal.title) ? goal.title : name,
    completed: typeof goal.completed === 'boolean' ? goal.completed : counted && goal.current >= goal.target,
    createdAt: timeOf(goal.createdAt),
    subgoals: cleanList(goal.subgoals, cleanSubgoal),
    ...(isDate(goal.targetDate) && { targetDate: goal.targetDate }),
    ...(counted && { current: goal.current, target: goal.target })
  };
}

function cleanReminder(reminder) {
  if (!isText(reminder.text) || !isDate(reminder.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminder.time)) return null;
  const repeat = sanitizeRepeat(reminder.repeat, reminder.date);
  return {
    id: idOf(reminder), text: reminder.text, date: reminder.date, time: reminder.time,
    completed: Boolean(reminder.completed), createdAt: timeOf(reminder.createdAt), ...(repeat && { repeat })
  };
}

const LIST_TYPES = ['checklist', 'todo', 'numbered', 'bulleted'];
const cleanListItem = (item) => typeof item.text === 'string' && { id: idOf(item), text: item.text, completed: Boolean(item.completed) };
const cleanUserList = (list) => isText(list.title) && {
  id: idOf(list),
  title: list.title,
  type: LIST_TYPES.includes(list.type) ? list.type : 'checklist',
  createdAt: timeOf(list.createdAt),
  items: cleanList(list.items, cleanListItem)
};

const cleanFocusLog = (log) => Number.isFinite(log.duration) && {
  id: idOf(log),
  duration: log.duration,
  timestamp: timeOf(log.timestamp),
  ...(isText(log.activityId) && { activityId: log.activityId })
};

// The notes of the file, read the way the app reads stored ones
function notesInFile({ notes }) {
  if (!notes) return [];
  const isReadable = (note) => isObject(note) && ['title', 'content', 'note', 'date'].every(key => note[key] == null || typeof note[key] === 'string');
  const usable = (value) => (Array.isArray(value) ? value.filter(isReadable).map(note => ({ ...note, id: idOf(note) })) : value);
  let list = notesOf({
    notes: usable(notes.legacy_notes), dailyNotes: notes.legacy_daily_notes, generalNotes: notes.legacy_general_notes, notesMigratedAt: notes.migrated_at
  });
  // The copies count only in a file from before the app moved everything into one list. After that they can be out of date.
  if (!notes.migrated_at) {
    const copies = (name, docs) => (Array.isArray(docs) ? docs.filter(d => isReadable(d) && isText(d.id)).map(d => readCopy(name, d.id, d)) : []);
    list = mergeNotes(list, [...copies('notes', notes.daily_notes), ...copies('generalNotes', notes.general_notes)]);
  }
  return list
    .filter(n => typeof n.title === 'string' && (n.type === 'general' || (isDate(n.date) && n.content.trim() !== '')))
    .map(n => ({ ...n, createdAt: timeOf(n.createdAt), updatedAt: timeOf(n.updatedAt) }));
}

function logsInFile({ logs }) {
  const stored = sanitizeDateMap(logs?.calendar_logs);
  if (Object.keys(stored).length > 0 || logs?.migrated_at || !Array.isArray(logs?.daily_log_documents)) return stored;
  return sanitizeDateMap(Object.fromEntries(logs.daily_log_documents.filter(isObject).map(d => [d.id, d.loggedSubActivityIds])));
}

const SESSION_TEXTS = ['subject', 'goalId', 'date', 'startTime', 'endTime', 'createdAt'];
function cleanSession(session, uid) {
  if (typeof session.id !== 'string' || !/^[\w-]{1,200}$/.test(session.id) || !Number.isFinite(session.duration)) return null;
  const data = { userId: uid, duration: session.duration, deep: session.deep !== false, completed: Boolean(session.completed) };
  if (Number.isFinite(session.targetDuration)) data.targetDuration = session.targetDuration;
  SESSION_TEXTS.forEach(name => {
    const value = session[name];
    if (typeof value === 'string' || value === null) data[name] = value;
    // A Firestore date, in a file from before the move to Supabase
    else if (Number.isFinite(value?.seconds)) data[name] = new Date(value.seconds * 1000).toISOString();
  });
  return { id: session.id, data };
}

const targetsOf = (activities) => activities.flatMap(a => [a.id, ...(a.subActivities || []).map(sub => sub.id)]);

/**
 * What a restore would add. It only ever adds: an item that is there, by its id, stays as it is, also when the file
 * has another version of it. So a second restore of the same file finds nothing to do.
 *
 * - root: the user document as it is now; sessionIds: the ids of the stored focus sessions
 * - fields: what to merge into the user document, empty when there is nothing
 * - rows: per kind of item how many are added and how many are there already; left out: entries that cannot be read
 */
export function planRestore(file, root, sessionIds, uid) {
  const fields = {};
  const rows = [];
  let unreadable = 0;
  const count = (label, added, present) => { if (added + present > 0) rows.push({ label, added, present }); };

  const addItems = (label, field, found, clean, isThere) => {
    const items = cleanList(found, clean);
    unreadable += (found?.length || 0) - items.length;
    const current = Array.isArray(root[field]) ? root[field] : [];
    const ids = new Set(current.map(item => String(item?.id)));
    const added = items.filter(item => {
      if (ids.has(String(item.id)) || isThere?.(item)) return false;
      ids.add(String(item.id));
      return true;
    });
    if (added.length > 0) fields[field] = [...current, ...added];
    count(label, added.length, items.length - added.length);
    return added;
  };

  const newActivities = addItems('Activities', 'activities', file.activities, cleanActivity);
  addItems('Goals', 'goals', file.goals, cleanGoal);
  addItems('Reminders', 'reminders', file.reminders, cleanReminder);
  addItems('Lists', 'lists', file.lists, cleanUserList);

  const currentNotes = notesOf(root);
  const noteKeys = new Set(currentNotes.flatMap(n => [noteKey(n), n.id]));
  const fileNotes = notesInFile(file);
  // A day has one note, so the note that is there stays
  const newNotes = fileNotes.filter(n => !noteKeys.has(noteKey(n)) && !noteKeys.has(n.id));
  if (newNotes.length > 0) fields.notes = [...currentNotes, ...newNotes].map(toStored);
  count('Notes', newNotes.length, fileNotes.length - newNotes.length);

  // Marks on days. Logs are history, so they are filled up for every activity that exists. Plans are taken over only
  // for the activities that come back, because the others may have a new plan.
  const isNew = new Set(targetsOf(newActivities));
  const isKnown = new Set([...targetsOf(Array.isArray(root.activities) ? root.activities : []), ...isNew]);
  const skippedNow = sanitizeDateMap(root.scheduleSkipped);
  const addMarks = (label, field, found, allowed) => {
    const current = sanitizeDateMap(root[field]);
    let added = 0;
    let present = 0;
    Object.entries(found).forEach(([date, ids]) => {
      if (!isDate(date)) return;
      const there = current[date] || [];
      const missing = ids.filter(id => {
        if (there.includes(id)) present += 1;
        return !there.includes(id) && allowed(id, date);
      });
      if (missing.length === 0) return;
      added += missing.length;
      fields[field] = { ...fields[field], [date]: [...there, ...missing] };
    });
    if (label) count(label, added, present);
  };
  addMarks('Logged entries', 'logs', logsInFile(file), (id, date) => isKnown.has(id) && !skippedNow[date]?.includes(id));
  addMarks('Planned entries', 'schedules', sanitizeDateMap(file.schedules), id => isNew.has(id));
  addMarks(null, 'scheduleSkipped', sanitizeDateMap(file.schedule_skipped), id => isNew.has(id));
  Object.entries(file.schedule_patterns || {}).forEach(([id, raw]) => {
    const pattern = isNew.has(id) && !root.schedulePatterns?.[id] && sanitizePatternEntry(raw);
    if (pattern) fields.schedulePatterns = { ...fields.schedulePatterns, [id]: pattern };
  });

  const focus = isObject(root.focusData) ? root.focusData : {};
  const fileFocus = file.focus_data || {};
  const names = (value) => (Array.isArray(value) ? [...new Set(value.filter(isText))] : []);
  const newFocus = {};
  let focusPresent = 0;
  ['subjects', 'tasks'].forEach(key => {
    const current = Array.isArray(focus[key]) ? focus[key] : [];
    const added = names(fileFocus[key]).filter(name => !current.includes(name));
    focusPresent += names(fileFocus[key]).length - added.length;
    if (added.length === 0) return;
    newFocus[key] = [...current, ...added];
    const done = key === 'tasks' ? added.filter(name => fileFocus.completedTasks?.[name] === true) : [];
    if (done.length > 0) newFocus.completedTasks = Object.fromEntries(done.map(name => [name, true]));
  });
  const newFocusNames = ['subjects', 'tasks'].reduce((sum, key) => sum + (newFocus[key] ? newFocus[key].length - (focus[key]?.length || 0) : 0), 0);
  if (newFocusNames > 0) fields.focusData = newFocus;
  count('Focus subjects and tasks', newFocusNames, focusPresent);
  addItems('Older focus entries', 'focusLogs', file.focus_logs, cleanFocusLog);

  const fileSessions = cleanList(file.focus_sessions, session => cleanSession(session, uid));
  unreadable += (file.focus_sessions?.length || 0) - fileSessions.length;
  const sessions = fileSessions.filter(session => !sessionIds.has(session.id));
  count('Focus sessions', sessions.length, fileSessions.length - sessions.length);

  return { fields, sessions, rows, unreadable, total: rows.reduce((sum, row) => sum + row.added, 0) };
}

/** Throws when the user document would get too big. The maps and lists are measured as they will be stored. */
export function assertRoomFor(root, fields) {
  if (Object.keys(fields).length === 0) return;
  const merged = { ...root };
  Object.entries(fields).forEach(([name, value]) => {
    merged[name] = isObject(value) ? { ...root[name], ...value } : value;
  });
  if (estimateBytes(merged) > MAX_WRITE_BYTES) {
    throw new RestoreError('There is not enough room for everything in this file, so nothing was restored. Delete some old items and try again.');
  }
}
