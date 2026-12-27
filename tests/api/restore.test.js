import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';
import { exportUserData, previewRestore, restoreUserData } from '../../src/api/user';
import { readExport, readExportFile, MAX_FILE_BYTES } from '../../src/utils/restore';

const UID = 'test-user-123';
const BASE = `users/${UID}`;
const session = (id, more) => ({ userId: UID, duration: 25, subject: 'Math', goalId: null, deep: true, completed: true, targetDuration: 25, date: '2026-01-20', startTime: 'a', endTime: 'b', createdAt: 'c', ...more });
const note = (id, more) => ({ id, type: 'general', title: id, date: null, content: 'text', favorite: false, isFavorite: false, createdAt: 1, updatedAt: 2, ...more });
const FULL = {
  agreed_to_terms: true, terms_version: 'v1', themePreferences: { currentTheme: 'cherry', isDarkMode: true },
  notesMigratedAt: 1, logsMigratedAt: 1,
  activities: [{ id: 'gym', name: 'Gym', createdAt: 1, subActivities: [{ id: 'legs', name: 'Legs', color: '#112233' }] }, { id: 'old', name: 'Old', createdAt: 1, subActivities: [], archivedAt: 5 }],
  goals: [{ id: 'g1', name: 'Read', title: 'Read', completed: false, createdAt: 1, subgoals: [{ id: 's1', name: 'One', completed: true, createdAt: 1 }], targetDate: '2026-12-31' }],
  reminders: [{ id: 'r1', text: 'Call', date: '2026-12-31', time: '09:00', completed: false, createdAt: 1, repeat: { type: 'monthly', monthDay: 31 } }],
  lists: [{ id: 'l1', title: 'Shop', type: 'todo', createdAt: 1, items: [{ id: 'i1', text: 'Milk', completed: true }] }],
  notes: [note('n1'), note('note_2026-01-20', { type: 'daily', title: '2026-01-20', date: '2026-01-20' })],
  schedules: { '2026-01-20': ['gym', 'legs'] }, logs: { '2026-01-20': ['gym'] }, scheduleSkipped: { '2026-01-21': ['legs'] },
  schedulePatterns: { gym: { type: 'weekly', weekdays: [1], monthDays: [], everyDays: 1, useLastDay: false, startDate: '2026-01-19', endDate: '2026-03-01', ongoing: false, updatedAt: 1 } },
  focusData: { subjects: ['Math'], tasks: ['Essay', 'Quiz'], completedTasks: { Quiz: true }, targetDuration: 40 },
  focusLogs: [{ id: 'f1', activityId: 'gym', duration: 600, timestamp: 1 }]
};
const EMPTY = { agreed_to_terms: true, terms_version: 'v2', notesMigratedAt: 1, logsMigratedAt: 1 };
const ITEMS = ['activities', 'goals', 'reminders', 'lists', 'notes', 'schedules', 'logs', 'scheduleSkipped', 'schedulePatterns', 'focusLogs'];

let files;
let writes;
const isMap = v => v && typeof v === 'object' && !Array.isArray(v);
const merge = (a, b) => Object.entries(b).reduce((all, [k, v]) => ({ ...all, [k]: isMap(v) ? merge(isMap(all[k]) ? all[k] : {}, v) : v }), a);
const snap = path => ({ id: path.split('/').at(-1), exists: () => path in files, data: () => structuredClone(files[path]), metadata: { fromCache: false } });
const root = () => files[BASE];
const sessionIds = () => Object.keys(files).filter(p => p.includes('/focusSessions/')).map(p => p.split('/').at(-1));
const file = (parts = {}) => ({ user_id: UID, exported_at: '2026-01-01', profile: {}, ...parts });
const asRead = data => readExport(JSON.stringify(data));

/** The export of an account that holds everything */
async function fullExport() {
  files = { [BASE]: structuredClone(FULL), [`${BASE}/focusSessions/a`]: session('a'), [`${BASE}/focusSessions/b`]: session('b') };
  return asRead(await exportUserData());
}

beforeEach(() => {
  vi.clearAllMocks();
  files = { [BASE]: { ...EMPTY } };
  writes = [];
  firestore.doc.mockImplementation((_db, ...parts) => ({ path: parts.join('/') }));
  firestore.collection.mockImplementation((_db, ...parts) => ({ path: parts.join('/') }));
  firestore.getDoc.mockImplementation(async ref => snap(ref.path));
  firestore.getDocs.mockImplementation(async ref => {
    const found = Object.keys(files).filter(p => p.startsWith(`${ref.path}/`)).map(snap);
    return { metadata: { fromCache: false }, forEach: visit => found.forEach(visit) };
  });
  firestore.runTransaction.mockImplementation(async (_db, run) => {
    const pending = [];
    const result = await run({ get: async ref => snap(ref.path), set: (ref, data, options) => { pending.push([ref.path, data, options]); } });
    pending.forEach(([path, data, options]) => {
      writes.push([path, data]);
      files[path] = options?.merge ? merge(files[path] || {}, data) : data;
    });
    return result;
  });
});

describe('restoring an export', () => {
  it('brings back everything into an empty account, except the profile', async () => {
    const saved = await fullExport();
    files = { [BASE]: { ...EMPTY } };

    const plan = await previewRestore(saved);
    expect(writes).toEqual([]);
    expect(plan).toMatchObject({ isOtherAccount: false, unreadable: 0 });
    expect(await restoreUserData(saved)).toBe(plan.total);

    ITEMS.forEach(key => expect(root()[key]).toEqual(FULL[key]));
    expect(root().focusData).toEqual({ subjects: ['Math'], tasks: ['Essay', 'Quiz'], completedTasks: { Quiz: true } });
    expect(files[`${BASE}/focusSessions/a`]).toEqual(session('a'));
    expect(root()).toMatchObject({ agreed_to_terms: true, terms_version: 'v2' });
    expect(root().themePreferences).toBeUndefined();
    expect(JSON.stringify(writes)).not.toContain('undefined');
  });

  it('adds nothing the second time', async () => {
    const saved = await fullExport();
    files = { [BASE]: { ...EMPTY } };
    await restoreUserData(saved);
    const after = JSON.stringify(files);

    expect(await previewRestore(saved)).toMatchObject({ total: 0, fields: {}, sessions: [] });
    expect(await restoreUserData(saved)).toBe(0);
    expect(JSON.stringify(files)).toBe(after);
  });

  it('leaves what is there as it is', async () => {
    const saved = await fullExport();
    const changed = {
      ...EMPTY,
      activities: [{ id: 'gym', name: 'Renamed', createdAt: 1, subActivities: [] }],
      goals: [{ id: 'g1', name: 'Changed' }, { id: 'g2', name: 'New' }],
      notes: [note('other', { type: 'daily', date: '2026-01-20', content: 'newer' })],
      logs: { '2026-01-20': ['x'], '2026-01-22': ['gym'] },
      schedules: { '2026-01-25': ['gym'] },
      focusData: { subjects: ['Art'], tasks: ['Quiz'], completedTasks: {}, targetDuration: 10 }
    };
    files = { [BASE]: structuredClone(changed), [`${BASE}/focusSessions/a`]: session('a', { subject: 'Mine' }) };
    await restoreUserData(saved);

    expect(root().activities).toEqual([changed.activities[0], FULL.activities[1]]);
    expect(root().goals).toEqual(changed.goals);
    expect(root().notes.map(n => [n.id, n.content])).toEqual([['other', 'newer'], ['n1', 'text']]);
    // History is filled up for an activity that exists; its plan and pattern are not touched
    expect(root().logs).toEqual({ '2026-01-20': ['x', 'gym'], '2026-01-22': ['gym'] });
    expect(root().schedules).toEqual(changed.schedules);
    expect(root().schedulePatterns).toBeUndefined();
    expect(root().focusData).toEqual({ subjects: ['Art', 'Math'], tasks: ['Quiz', 'Essay'], completedTasks: {}, targetDuration: 10 });
    expect(files[`${BASE}/focusSessions/a`].subject).toBe('Mine');
    expect(sessionIds()).toEqual(['a', 'b']);
  });

  it('completes after a failure halfway', async () => {
    const saved = await fullExport();
    files = { [BASE]: { ...EMPTY } };
    const works = firestore.runTransaction.getMockImplementation();
    firestore.runTransaction.mockImplementationOnce(works).mockRejectedValueOnce(new Error('offline'));

    await expect(restoreUserData(saved)).rejects.toThrow('offline');
    expect(sessionIds()).toEqual([]);
    expect(await restoreUserData(saved)).toBe(2);
    expect(sessionIds()).toEqual(['a', 'b']);
    expect(root().activities).toHaveLength(2);
  });

  it('counts from the data at the moment of the restore, not of the preview', async () => {
    const saved = asRead(file({ goals: FULL.goals }));
    expect((await previewRestore(saved)).total).toBe(1);
    files[BASE].goals = [{ id: 'g1', name: 'Added on another device' }];
    expect(await restoreUserData(saved)).toBe(0);
    expect(root().goals[0].name).toBe('Added on another device');
  });

  it('gives sessions of another account to this one, in parts when there are many', async () => {
    const sessions = Array.from({ length: 401 }, (_, i) => ({ id: `s${i}`, ...session('', { userId: 'someone', createdAt: { seconds: 60, nanoseconds: 0 } }) }));
    const saved = asRead(file({ user_id: 'someone', focus_sessions: sessions }));
    expect((await previewRestore(saved)).isOtherAccount).toBe(true);
    await restoreUserData(saved);

    expect(sessionIds()).toHaveLength(401);
    expect(files[`${BASE}/focusSessions/s400`]).toMatchObject({ userId: UID, createdAt: '1970-01-01T00:01:00.000Z' });
    expect(firestore.runTransaction).toHaveBeenCalledTimes(3);
  });

  it('refuses before the first write when it would not fit', async () => {
    const big = asRead(file({ notes: { legacy_notes: [note('big', { content: 'x'.repeat(500000) })] }, focus_sessions: [{ id: 'a', ...session('a') }] }));
    files[BASE].lists = [{ id: 'l', title: 'x'.repeat(450000) }];
    await expect(previewRestore(big)).rejects.toThrow('not enough room');
    await expect(restoreUserData(big)).rejects.toThrow('not enough room');
    expect(writes).toEqual([]);
  });

  it.each([
    ['notes were not moved yet', () => { delete files[BASE].notesMigratedAt; }],
    ['logs were not moved yet', () => { delete files[BASE].logsMigratedAt; }],
    ['only the cache answers', () => { firestore.getDocs.mockResolvedValue({ metadata: { fromCache: true }, forEach: () => {} }); }]
  ])('refuses when the %s', async (_name, prepare) => {
    prepare();
    await expect(restoreUserData(asRead(file({ goals: FULL.goals })))).rejects.toMatchObject({ code: 'restore' });
    expect(writes).toEqual([]);
  });
});

describe('files from older versions', () => {
  it('reads the copies of notes and logs, and the user document wins over them', async () => {
    const saved = asRead(file({
      logs: { calendar_logs: {}, daily_log_documents: [{ id: '2026-01-20', loggedSubActivityIds: ['gym'] }] },
      activities: FULL.activities,
      notes: {
        legacy_notes: [note('note_2026-01-20', { type: 'daily', date: '2026-01-20', content: 'main' })],
        daily_notes: [{ id: '2026-01-20', content: 'copy' }, { id: '2026-01-21', note: 'only copy', updatedAt: { seconds: 5 } }],
        general_notes: [{ id: 'g', title: 'General', content: 'x' }]
      }
    }));
    await restoreUserData(saved);
    expect(root().logs).toEqual({ '2026-01-20': ['gym'] });
    expect(root().notes.map(n => n.content).sort()).toEqual(['main', 'only copy', 'x']);
    expect(root().notes.find(n => n.content === 'only copy').updatedAt).toBe(5000);
  });

  it('ignores the copies of an account that was moved, because they can be out of date', async () => {
    const saved = asRead(file({
      activities: FULL.activities,
      logs: { calendar_logs: {}, migrated_at: 5, daily_log_documents: [{ id: '2026-01-20', loggedSubActivityIds: ['gym'] }] },
      notes: { legacy_notes: [], migrated_at: 5, daily_notes: [{ id: '2026-01-21', content: 'deleted' }], legacy_general_notes: { x: { title: 'deleted', content: 'y' } } }
    }));
    await restoreUserData(saved);
    expect(root().logs).toBeUndefined();
    expect(root().notes).toBeUndefined();
  });

  it('finds items without an id again', async () => {
    const saved = asRead(file({ goals: [{ title: 'No id', current: 3, target: 3 }], notes: { legacy_notes: [{ title: 'Loose', content: 'x' }] } }));
    expect(await restoreUserData(saved)).toBe(2);
    expect(root().goals[0]).toMatchObject({ name: 'No id', completed: true });
    expect(await restoreUserData(saved)).toBe(0);
  });
});

describe('files that are not right', () => {
  it.each([
    ['no JSON', 'hello', 'cannot be read'],
    ['a cut-off file', '{"user_id":"a","go', 'cannot be read'],
    ['another JSON file', '{"name":"package"}', 'not a BitHab export'],
    ['a list', '[]', 'not a BitHab export'],
    ['a part of the wrong shape', JSON.stringify(file({ goals: { a: 1 } })), '"goals" part']
  ])('refuses %s', (_name, text, message) => {
    expect(() => readExport(text)).toThrow(message);
  });

  it('refuses a file that is too large without reading it', async () => {
    const text = vi.fn();
    await expect(readExportFile({ size: MAX_FILE_BYTES + 1, text })).rejects.toThrow('too large');
    expect(text).not.toHaveBeenCalled();
  });

  it('leaves out what cannot be read, and says how many', async () => {
    const saved = asRead(file({
      activities: [null, 'x', { id: 'a' }, { id: 'ok', name: 'Ok', subActivities: 'no', extra: 'dropped' }, { id: 'css', name: 'Css', subActivities: [{ id: 's', name: 'S', color: 'url(https://example.com)' }] }],
      reminders: [{ id: 'r', text: 'Bad day', date: '2026-02-31', time: '09:00' }, { id: 'r2', text: 'Bad time', date: '2026-02-01', time: '25:00' }],
      lists: [{ id: 'l', title: 'L', type: 'weird', items: [null, { text: 5 }, { id: 'i', text: 'ok' }] }],
      notes: { legacy_notes: [null, { id: 'n', title: 'x', content: { a: 1 } }, note('fine')], daily_notes: [{ id: 'x', content: 5 }, { id: 'nodate', content: 'x' }], legacy_daily_notes: 5 },
      logs: { calendar_logs: { someday: ['ok'], '2026-01-20': ['ok', 5, 'gone'] } },
      schedule_patterns: { ok: 5 },
      focus_data: { subjects: 'no', tasks: [1, 'T'], completedTasks: 5 },
      focus_logs: [{ duration: 'x' }],
      focus_sessions: [{ id: '../../other', duration: 5 }, { duration: 5 }, { id: 'fine', duration: 5, extra: 'dropped' }]
    }));
    const plan = await previewRestore(saved);
    await restoreUserData(saved);

    expect(plan.unreadable).toBe(8);
    expect(root().activities.map(a => a.id)).toEqual(['ok', 'css']);
    expect(root().activities[0]).toEqual({ id: 'ok', name: 'Ok', createdAt: expect.any(Number), subActivities: [] });
    expect(root().activities[1].subActivities[0].color).toBe('#3B82F6');
    expect(root().reminders).toBeUndefined();
    expect(root().lists[0]).toMatchObject({ type: 'checklist', items: [{ id: 'i' }] });
    expect(root().notes.map(n => n.id)).toEqual(['fine']);
    expect(root().logs).toEqual({ '2026-01-20': ['ok'] });
    expect(root().focusData).toEqual({ tasks: ['T'] });
    expect(sessionIds()).toEqual(['fine']);
    expect(files[`${BASE}/focusSessions/fine`]).toEqual({ userId: UID, duration: 5, deep: true, completed: false });
  });
});
