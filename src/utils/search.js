import { formatReminderWhen, parseLocalDateStr } from './date';

const BEFORE_MATCH = 40;
const SNIPPET_LENGTH = 160;

// Accented letters can be stored in two ways that look the same
const clean = (text) => (typeof text === 'string' ? text.normalize('NFC') : '');

/** A pattern for the text exactly as typed, ignoring case, where any white space matches any other. Null for an empty search. */
export function searchPattern(query) {
  const text = clean(query).trim();
  if (!text) return null;
  const literal = text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(literal, 'iu');
}

/** Splits text into { text, isMatch } parts, to mark every match. */
export function markMatches(text, pattern) {
  const parts = [];
  let end = 0;
  for (const match of text.matchAll(new RegExp(pattern.source, 'giu'))) {
    if (match.index > end) parts.push({ text: text.slice(end, match.index), isMatch: false });
    parts.push({ text: match[0], isMatch: true });
    end = match.index + match[0].length;
  }
  if (end < text.length) parts.push({ text: text.slice(end), isMatch: false });
  return parts;
}

/** The part of a long text around its first match. Counted in whole characters, so an emoji is never cut in half. */
function snippet(text, match) {
  const before = [...text.slice(0, match.index)];
  const after = [...text.slice(match.index)];
  const length = Math.max(SNIPPET_LENGTH, [...match[0]].length);
  return (before.length > BEFORE_MATCH ? '…' : '')
    + before.slice(-BEFORE_MATCH).join('')
    + after.slice(0, length).join('')
    + (after.length > length ? '…' : '');
}

/**
 * One result per item: { id, openId, title, isTitleMatch, detail, lines }. openId is what to show on the item's page: the item,
 * or its first matching part when the title does not match. Lines are the matching parts, with their first match in view.
 */
function resultFor(pattern, { id, title, isTitleSearched = true, detail = '', parts = [] }) {
  const shownTitle = clean(title);
  const lines = [];
  let firstPartId = null;
  for (const part of parts) {
    const text = clean(part.text);
    const match = pattern.exec(text);
    if (match) {
      lines.push(snippet(text, match));
      firstPartId ??= part.id;
    }
  }
  const isTitleMatch = isTitleSearched && pattern.test(shownTitle);
  if (!isTitleMatch && lines.length === 0) return null;
  return { id, openId: isTitleMatch ? id : firstPartId ?? id, title: shownTitle, isTitleMatch, detail, lines };
}

const namedParts = (items) => (items || []).map(item => ({ id: item.id, text: item.name }));

const dayTitle = (date) => (
  parseLocalDateStr(date)?.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) || 'Daily note'
);

// How each kind of item is searched, in the order the groups are shown
export const SEARCH_KINDS = [
  {
    kind: 'notes', label: 'Notes', icon: 'fa-sticky-note', path: '/notes',
    read: note => (note.type === 'daily'
      // Its title is only its day
      ? { title: dayTitle(note.date), isTitleSearched: false, detail: 'Daily note' }
      : { title: note.title || 'Untitled Note' }),
    parts: note => [{ text: note.content }]
  },
  {
    kind: 'lists', label: 'Lists', icon: 'fa-list', path: '/lists',
    read: list => ({ title: list.title }),
    parts: list => list.items
  },
  {
    kind: 'goals', label: 'Goals', icon: 'fa-bullseye', path: '/goals',
    read: goal => ({ title: goal.name || goal.title, detail: goal.completed ? 'Completed' : '' }),
    parts: goal => namedParts(goal.subgoals)
  },
  {
    kind: 'activities', label: 'Habits', icon: 'fa-chart-line', path: '/activities',
    read: activity => ({ title: activity.name, detail: activity.archivedAt ? 'Archived' : '' }),
    parts: activity => namedParts(activity.subActivities)
  },
  {
    kind: 'reminders', label: 'Reminders', icon: 'fa-bell', path: '/reminders',
    read: reminder => ({
      title: reminder.text,
      detail: `${formatReminderWhen(reminder.date, reminder.time)}${reminder.completed ? ' · Done' : ''}`
    }),
    parts: () => []
  }
];

/** Every kind that has a match, with its results. data holds one array per kind. */
export function searchAll(data, query) {
  const pattern = searchPattern(query);
  if (!pattern) return [];
  return SEARCH_KINDS.map(({ kind, label, icon, path, read, parts }) => ({
    kind, label, icon, path,
    results: (data[kind] || [])
      .map(item => resultFor(pattern, { id: item.id, ...read(item), parts: parts(item) || [] }))
      .filter(Boolean)
  })).filter(group => group.results.length > 0);
}
