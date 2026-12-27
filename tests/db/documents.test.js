// The document functions on the real database functions. The other suites mock them.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, runTransaction, setDoc, where } from '../../src/api/documents';
import { createDatabase, createFakeClient } from './database';

vi.unmock('../../src/api/documents');

const ME = '11111111-1111-4111-8111-111111111111';
const merge = { merge: true };
let pg;
let db;
let fake;
let me;

const tab = (options = {}) => createFakeClient(pg, { claims: { sub: ME }, fake: options });
const other = (data, options = merge) => setDoc(doc(tab(), 'users', ME), data, options);
const read = async () => (await getDoc(doc(tab(), 'users', ME))).data();

beforeAll(async () => {
  pg = await createDatabase();
  await pg.query('insert into auth.users values ($1)', [ME]);
});
beforeEach(async () => {
  await pg.exec('delete from public.user_documents; delete from public.user_subdocuments');
  fake = {};
  db = tab(fake);
  me = doc(db, 'users', ME);
});
afterAll(() => pg?.close());

describe('setDoc', () => {
  it('merges maps key by key, and replaces lists and empty maps', async () => {
    await setDoc(me, { logs: { d1: ['a'], d2: ['b'] }, focusData: { subjects: ['x'], completedTasks: { t: true } }, goals: [{ id: 1, name: 'n' }], schedules: { d: ['a'] } });
    await setDoc(me, { logs: { d2: ['c'], d3: [] }, focusData: { completedTasks: { u: true } }, goals: [{ id: 2 }], schedules: {} }, merge);
    expect(await read()).toEqual({
      logs: { d1: ['a'], d2: ['c'], d3: [] },
      focusData: { subjects: ['x'], completedTasks: { t: true, u: true } },
      goals: [{ id: 2 }],
      schedules: {}
    });
  });

  it('replaces exactly the named fields with mergeFields', async () => {
    await setDoc(me, { logs: { d1: ['a'] }, focusData: { completedTasks: { t: true } }, goals: [] });
    await setDoc(me, { focusData: { subjects: [] }, goals: [{ id: 1 }] }, { mergeFields: ['focusData'] });
    expect(await read()).toEqual({ logs: { d1: ['a'] }, focusData: { subjects: [] }, goals: [] });
  });

  it('loses nothing when many parts of the app write at once', async () => {
    const fields = ['activities', 'goals', 'reminders', 'lists', 'notes'];
    await Promise.all(fields.map((field, i) => setDoc(doc(i % 2 ? db : tab(), 'users', ME), { [field]: [field] }, merge)));
    expect(await read()).toEqual(Object.fromEntries(fields.map(field => [field, [field]])));
  });

  it.each([[{ goals: undefined }], [{ goals: [{ name: undefined }] }], [{ lastUpdated: NaN }]])('refuses %o, as Firestore did', async (data) => {
    await expect(setDoc(me, data, merge)).rejects.toMatchObject({ code: 'invalid-argument' });
    expect(db.requests).toEqual([]);
  });

  it('keeps text, numbers and empty values exactly', async () => {
    const data = { text: 'héllo 👋 "q" \\ \n <b>', zero: 0, big: 1767225600123, half: 0.1, no: null, list: [[], {}, ''], '': 'empty key', 'a.b/c': 1 };
    await setDoc(me, { focusData: data });
    expect((await read()).focusData).toEqual(data);
  });

  it('rejects when the write fails, and tries again only without a connection', async () => {
    await expect(setDoc(me, { goals: 'x' }, merge)).rejects.toMatchObject({ code: 'permission-denied' });
    expect(db.requests).toEqual(['write']);

    vi.useFakeTimers();
    try {
      fake.offline = true;
      const saved = setDoc(me, { goals: ['later'] }, merge);
      await vi.advanceTimersByTimeAsync(500);
      fake.offline = false;
      await vi.runAllTimersAsync();
      await saved;
      fake.offline = true;
      const failed = expect(setDoc(me, { goals: ['lost'] }, merge)).rejects.toMatchObject({ code: 'unavailable' });
      await vi.runAllTimersAsync();
      await failed;
    } finally {
      vi.useRealTimers();
    }
    expect(await read()).toEqual({ goals: ['later'] });
  });

  it('does not write into the account that signed in meanwhile', async () => {
    db.signInAs({ sub: '99999999-9999-4999-8999-999999999999' });
    await expect(setDoc(me, { goals: [] }, merge)).rejects.toMatchObject({ code: 'permission-denied' });
    // Without this check the answer would be "there is no document", which looks like an empty account
    await expect(getDoc(me)).rejects.toMatchObject({ code: 'permission-denied' });
    db.signInAs(null);
    await expect(getDoc(me)).rejects.toMatchObject({ code: 'permission-denied' });
  });
});

describe('getDoc', () => {
  it('sends one request for all who ask at the same time, and gives each its own copy', async () => {
    await other({ goals: [{ id: 1 }] });
    const [first, second] = await Promise.all([getDoc(me), getDoc(me), getDoc(me)]);
    first.data().goals.push('mine');
    expect(second.data()).toEqual({ goals: [{ id: 1 }] });
    expect(db.requests).toEqual(['select data,version user_documents']);
  });

  it('never answers with what was there before a write of this tab', async () => {
    await other({ goals: ['old'] });
    const before = getDoc(me);
    const write = setDoc(me, { goals: ['new'] }, merge);
    const during = getDoc(me);
    expect((await before).data().goals).toEqual(['new']);
    expect((await during).data().goals).toEqual(['new']);
    await write;
  });

  it('rejects when it cannot read', async () => {
    fake.offline = true;
    await expect(getDoc(me)).rejects.toMatchObject({ code: 'unavailable' });
  });
});

describe('getDocs', () => {
  const sessions = () => collection(db, 'users', ME, 'focusSessions');

  it('reads every page, also when the server gives fewer rows than asked for', async () => {
    await pg.query("insert into public.user_subdocuments (user_id, collection, id, data) select $1, 'focusSessions', 's' || lpad(i::text, 5, '0'), jsonb_build_object('i', i) from generate_series(1, 2345) i", [ME]);
    const all = await getDocs(sessions());
    expect(all.size).toBe(2345);
    expect(new Set(all.docs.map(d => d.id)).size).toBe(2345);
    fake.maxRows = 700;
    expect((await getDocs(sessions())).size).toBe(2345);
  });

  it('answers the 2 questions of the insights page', async () => {
    const rows = { a: { date: '2026-01-02', duration: 9 }, b: { date: '2026-01-10', duration: 100 }, c: { date: '2025-12-31', duration: 25 }, d: { duration: 30 }, e: { date: '2026-01-05' } };
    for (const [id, data] of Object.entries(rows)) await setDoc(doc(db, 'users', ME, 'focusSessions', id), data);
    const ids = async (...rules) => (await getDocs(query(sessions(), ...rules))).docs.map(d => d.id);
    expect(await ids(where('date', '>=', '2026-01-01'), orderBy('date'))).toEqual(['a', 'e', 'b']);
    // By number, not by text, and never a session without a duration
    expect(await ids(orderBy('duration', 'desc'), limit(1))).toEqual(['b']);
    expect(await ids(orderBy('duration', 'desc'))).toEqual(['b', 'd', 'c', 'a']);
  });

  it('is empty without documents, and rejects when it cannot read', async () => {
    expect(await getDocs(sessions())).toMatchObject({ empty: true, size: 0, metadata: { fromCache: false } });
    fake.offline = true;
    await expect(getDocs(sessions())).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('addDoc makes an id that a restore accepts', async () => {
    const { id } = await addDoc(sessions(), { duration: 1 });
    expect(id).toMatch(/^[\w-]{1,200}$/);
    expect((await getDocs(sessions())).docs.map(d => d.id)).toEqual([id]);
  });
});

describe('runTransaction', () => {
  it('runs again when another device changed what it read', async () => {
    await other({ lastUpdated: 1 });
    let runs = 0;
    const result = await runTransaction(db, async (transaction) => {
      const seen = (await transaction.get(me)).data().lastUpdated;
      runs += 1;
      if (runs === 1) await other({ lastUpdated: 10 });
      transaction.set(me, { lastUpdated: seen + 1 }, merge);
      return seen;
    });
    expect([runs, result, (await read()).lastUpdated]).toEqual([2, 10, 11]);
  });

  it('notices that a document it did not find was made meanwhile', async () => {
    let runs = 0;
    await runTransaction(db, async (transaction) => {
      const exists = (await transaction.get(me)).exists();
      runs += 1;
      if (runs === 1) await other({ goals: ['theirs'] });
      if (!exists) transaction.set(me, { goals: ['mine'] });
    });
    expect(await read()).toEqual({ goals: ['theirs'] });
  });

  it('writes everything or nothing', async () => {
    const session = (id) => doc(db, 'users', ME, 'focusSessions', id);
    await expect(runTransaction(db, async (transaction) => {
      transaction.set(session('one'), { duration: 1 });
      transaction.set(me, { goals: 'not a list' }, merge);
    })).rejects.toMatchObject({ code: 'permission-denied' });
    expect((await getDocs(collection(db, 'users', ME, 'focusSessions'))).size).toBe(0);
  });

  it('gives up after 5 tries, and at once when it is offline or the change itself fails', async () => {
    const never = vi.fn(async (transaction) => {
      await transaction.get(me);
      await other({ lastUpdated: Math.random() });
      transaction.set(me, { goals: [] }, merge);
    });
    await expect(runTransaction(db, never)).rejects.toMatchObject({ code: 'aborted' });
    expect(never).toHaveBeenCalledTimes(5);
    await expect(runTransaction(db, async () => { throw new Error('full'); })).rejects.toThrow('full');
    fake.offline = true;
    await expect(runTransaction(db, async (transaction) => transaction.set(me, { goals: [] }))).rejects.toMatchObject({ code: 'unavailable' });
  });
});

describe('onSnapshot', () => {
  const flush = () => new Promise(resolve => { setTimeout(resolve, 60); });
  // The event of the change that another device made. Without a version, as for a row that is too large
  const event = (row = {}) => { db.channels[0].listener({ new: row }); return flush(); };
  let stops;
  const listen = () => {
    const seen = [];
    stops.push(onSnapshot(me, snap => seen.push(snap.data()?.goals), error => seen.push(error.code)));
    return seen;
  };
  beforeEach(() => { stops = []; });
  const stopAll = () => stops.forEach(stop => stop());

  it('tells everybody in the tab over one channel, and closes it after the last', async () => {
    await other({ goals: [1] });
    const first = listen();
    const second = listen();
    await flush();
    const late = listen();
    await flush();
    await other({ goals: [2] });
    await event();
    expect([first, second, late]).toEqual([[[1], [2]], [[1], [2]], [[1], [2]]]);
    expect(db.channels).toHaveLength(1);
    expect(db.channels[0].filter).toMatchObject({ table: 'user_documents', filter: `user_id=eq.${ME}` });
    stopAll();
    expect(db.channels).toHaveLength(0);
    await other({ goals: [3] });
    await flush();
    expect(first).toEqual([[1], [2]]);
  });

  it('says that there is no document', async () => {
    const seen = [];
    stops.push(onSnapshot(me, snap => seen.push(snap.exists())));
    await flush();
    expect(seen).toEqual([false]);
    stopAll();
  });

  it('hears a write of this tab without any event, and skips its echo', async () => {
    const seen = listen();
    await flush();
    await setDoc(me, { goals: ['mine'] }, merge);
    await flush();
    expect(seen).toEqual([undefined, ['mine']]);
    const { length } = db.requests;
    await event({ version: 1 });
    expect(db.requests).toHaveLength(length);
    stopAll();
  });

  it('never hears old data while a write is on its way', async () => {
    await other({ goals: ['old'] });
    const seen = listen();
    await flush();
    // Another device changes something else, and its event comes while this tab saves
    await other({ lastUpdated: 5 });
    const write = setDoc(me, { goals: ['new'] }, merge);
    db.channels[0].listener({ new: {} });
    await write;
    await flush();
    expect(seen).toEqual([['old'], ['new']]);
    stopAll();
  });

  it('catches up after a lost connection, without loading the document when nothing changed', async () => {
    await other({ goals: [1] });
    const seen = listen();
    await flush();
    const { length } = db.requests;
    db.channels[0].connect();
    await flush();
    expect(db.requests.slice(length)).toEqual(['select version user_documents']);
    await other({ goals: [2] });
    window.dispatchEvent(new Event('online'));
    await flush();
    expect(seen).toEqual([[1], [2]]);
    stopAll();
  });

  it('reports a failed read once and recovers', async () => {
    await other({ goals: [1] });
    fake.offline = true;
    const seen = listen();
    await flush();
    window.dispatchEvent(new Event('online'));
    await flush();
    expect(seen).toEqual(['unavailable']);
    fake.offline = false;
    window.dispatchEvent(new Event('online'));
    await flush();
    expect(seen).toEqual(['unavailable', [1]]);
    stopAll();
  });

  it('drops the state after a delete', async () => {
    const note = doc(db, 'users', ME, 'notes', 'd');
    await setDoc(note, { note: 'x' });
    await deleteDoc(note);
    expect((await getDoc(note)).exists()).toBe(false);
  });
});
