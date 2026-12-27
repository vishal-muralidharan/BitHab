import { formatLocalDateStr } from './date';
import { createId } from './id';

function normalizeNote(n) {
  const isDaily = n.type === 'daily' || Boolean(n.date && !n.title) || (/^\d{4}-\d{2}-\d{2}$/.test(n.id) && !n.title);
  const dateStr = n.date || (/^\d{4}-\d{2}-\d{2}$/.test(n.id) ? n.id : (isDaily ? formatLocalDateStr() : null));
  const id = n.id || (dateStr ? `note_${dateStr}` : createId('note_'));
  const content = n.content || n.note || '';
  const title = n.title || (isDaily ? (dateStr || 'Daily Note') : 'Untitled Note');
  const fav = n.favorite !== undefined ? Boolean(n.favorite) : Boolean(n.isFavorite);

  return {
    id,
    type: isDaily ? 'daily' : 'general',
    title,
    date: dateStr,
    content,
    favorite: fav,
    isFavorite: fav,
    createdAt: n.createdAt || Date.now(),
    updatedAt: n.updatedAt || Date.now()
  };
}

// Daily notes are one per date, everything else is its own note
export const noteKey = (n) => (n.type === 'daily' && n.date ? `daily_${n.date}` : n.id);

export const hasText = (n) => Boolean(n.content && n.content.trim());

// The same text gives the same id, so two devices that keep the same second note make one note, not two
export function textId(text) {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${hash.toString(36)}${text.length.toString(36)}`;
}

/**
 * One entry per key. A day can be stored twice: the last entry with text stands for it, so that a blank one never
 * hides it, and any other text is kept as a general note. It is stored that way with the next save.
 */
function collapseDays(list) {
  const groups = new Map();
  list.forEach(n => groups.set(noteKey(n), [...(groups.get(noteKey(n)) || []), n]));

  return Array.from(groups.values()).flatMap(entries => {
    const last = entries[entries.length - 1];
    const winner = entries.findLast(hasText) || last;
    const text = winner.content.trim();
    const isOther = n => n.type === 'daily' && hasText(n) && n.content.trim() !== text;
    const favorite = entries.some(n => n.favorite && !isOther(n));
    const others = new Map(entries.filter(isOther).map(n => [n.content.trim(), {
      ...n,
      id: `day_${n.date}_${textId(n.content.trim())}`,
      type: 'general',
      title: `${n.date} (another note)`,
      date: null
    }]));
    return [{ ...winner, favorite, isFavorite: favorite }, ...others.values()];
  });
}

export function extractNotes(rawNotes) {
  if (Array.isArray(rawNotes)) {
    return collapseDays(rawNotes.map(normalizeNote));
  }
  if (typeof rawNotes === 'object' && rawNotes !== null) {
    return Object.entries(rawNotes).map(([key, noteVal]) => {
      const value = typeof noteVal === 'object' && noteVal !== null ? noteVal : { content: noteVal };
      const note = { content: String(value.content || value.note || ''), favorite: Boolean(value.favorite || value.isFavorite) };
      // The key is the day of a daily note and the id of a general one
      return normalizeNote(/^\d{4}-\d{2}-\d{2}$/.test(key)
        ? { ...note, id: `note_${key}`, type: 'daily', date: key, title: key }
        : { ...note, id: key, type: 'general', title: value.title });
    });
  }
  return [];
}

export function mergeNotes(primary, secondary) {
  const map = new Map();
  // Insert secondary source first
  if (Array.isArray(secondary)) {
    secondary.forEach(n => {
      if (!n) return;
      const key = noteKey(n);
      map.set(key, n);
    });
  }
  // Overlay primary
  if (Array.isArray(primary)) {
    primary.forEach(n => {
      if (!n) return;
      const key = noteKey(n);
      const existing = map.get(key);
      if (existing) {
        const content = hasText(n) ? n.content : (existing.content || '');
        const favorite = Boolean(n.favorite || existing.favorite);
        map.set(key, { ...existing, ...n, content, favorite, isFavorite: favorite });
      } else {
        map.set(key, n);
      }
    });
  }
  return Array.from(map.values());
}

// Every note in the user document, with the two fields that older versions wrote
export function notesOf(data) {
  const older = data.notesMigratedAt ? [] : [data.dailyNotes, data.generalNotes].map(extractNotes);
  return older.reduce(mergeNotes, extractNotes(data.notes));
}

// Never passes undefined to the database (Rule 5). A note keeps its own updatedAt.
export const toStored = (n) => ({
  id: n.id || createId('note_'),
  type: n.type || 'daily',
  title: n.title !== undefined && n.title !== null ? String(n.title) : '',
  date: n.date || null,
  content: n.content !== undefined && n.content !== null ? String(n.content) : '',
  favorite: Boolean(n.favorite),
  isFavorite: Boolean(n.isFavorite),
  createdAt: n.createdAt || Date.now(),
  updatedAt: n.updatedAt || Date.now()
});

export function readCopy(name, id, data) {
  const content = data.content || data.note || '';
  const favorite = data.favorite !== undefined ? Boolean(data.favorite) : Boolean(data.isFavorite);
  const { createdAt, updatedAt } = data;
  if (name === 'notes') {
    const date = data.date || id;
    return normalizeNote({ id, type: 'daily', date, title: date, content, favorite, createdAt, updatedAt });
  }
  return normalizeNote({ id, type: 'general', title: data.title || 'Untitled Note', content, favorite, createdAt, updatedAt });
}
