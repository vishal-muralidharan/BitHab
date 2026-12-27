// Who may read and write what, on the real migrations. These are the cases of the Firestore rules, moved over.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { collection, deleteDoc, doc, getDoc, getDocs, runTransaction, serverTimestamp, setDoc } from '../../src/api/documents';
import { createDatabase, createFakeClient, requestAs } from './database';

vi.unmock('../../src/api/documents');

const OWNER = '11111111-1111-4111-8111-111111111111';
const STRANGER = '22222222-2222-4222-8222-222222222222';
const NEWCOMER = '33333333-3333-4333-8333-333333333333';
const BOSS = '44444444-4444-4444-8444-444444444444';
const DAY = '2026-01-20';
const merge = { merge: true };

// One document as the app writes it, for each place under the user document
const SUB_DOCUMENTS = [
  ['notes', DAY, { note: 'Text', content: 'Text', date: DAY, type: 'daily', favorite: false, updatedAt: 1 }],
  ['generalNotes', 'note_1', { title: 'Idea', note: 'Text', content: 'Text', type: 'general', favorite: true, updatedAt: 1 }],
  ['logs', DAY, { loggedSubActivityIds: ['gym'], lastUpdated: 1 }],
  ['focusSessions', 'session_1', { userId: OWNER, duration: 1, subject: 'Maths', goalId: null, deep: true, targetDuration: 25, completed: false, date: DAY }]
];

// Every field of the user document as the app writes it, and a value of another type
const FIELDS = {
  activities: [[{ id: 'a' }], {}],
  goals: [[{ id: 'g' }], 'x'],
  reminders: [[], {}],
  lists: [[], null],
  notes: [[{ id: 'n' }], { [DAY]: 'text' }],
  focusLogs: [[], 5],
  schedules: [{ [DAY]: ['a'] }, []],
  logs: [{ [DAY]: ['a'] }, []],
  scheduleSkipped: [{}, 'x'],
  schedulePatterns: [{ a: { type: 'weekly' } }, []],
  focusData: [{ subjects: [], tasks: [], completedTasks: {}, targetDuration: 25 }, []],
  themePreferences: [{ currentTheme: 'cherry', isDarkMode: true, lastUpdated: 1 }, 'cherry'],
  notesMigratedAt: [1, 'yes'],
  logsMigratedAt: [1, true],
  lastUpdated: [1.5, '1'],
  lastUpdatedBy: ['restore', 5],
  terms_version: ['2026-12-24', 5],
  agreed_to_terms: [true, 'yes'],
  agreed_to_terms_at: [serverTimestamp(), 'now']
};

let pg;
const claims = (sub, app_metadata = {}) => ({ sub, app_metadata });
const as = (who) => createFakeClient(pg, { claims: who && claims(who) });
const home = (who) => doc(as(who), 'users', OWNER);
const denied = (action) => expect(action).rejects.toMatchObject({ code: 'permission-denied' });
// Straight at a table, past the app
const direct = (who, sql) => requestAs(pg, who && claims(who), tx => tx.query(sql));
const stored = async (sql) => (await pg.query(sql)).rows;

beforeAll(async () => {
  pg = await createDatabase();
  for (const id of [OWNER, STRANGER, NEWCOMER, BOSS]) await pg.query('insert into auth.users values ($1)', [id]);
});
beforeEach(async () => {
  await pg.exec('delete from public.user_documents; delete from public.user_subdocuments; delete from public.system_config');
  await pg.query('insert into public.user_documents (user_id, data) values ($1, $2)', [OWNER, { agreed_to_terms: true, goals: [] }]);
  for (const [name, id, data] of SUB_DOCUMENTS) {
    await pg.query('insert into public.user_subdocuments (user_id, collection, id, data) values ($1, $2, $3, $4)', [OWNER, name, id, data]);
  }
});
afterAll(() => pg?.close());

describe('the owner', () => {
  it('reads and changes the user document', async () => {
    expect((await getDoc(home(OWNER))).data()).toEqual({ agreed_to_terms: true, goals: [] });
    await setDoc(home(OWNER), { goals: [{ id: 'g1', name: 'Goal' }], lastUpdated: 1 }, merge);
    expect((await getDoc(home(OWNER))).data()).toEqual({ agreed_to_terms: true, goals: [{ id: 'g1', name: 'Goal' }], lastUpdated: 1 });
  });

  it('creates the user document on the first sign-in', async () => {
    const mine = doc(as(NEWCOMER), 'users', NEWCOMER);
    expect((await getDoc(mine)).exists()).toBe(false);
    await setDoc(mine, { agreed_to_terms: true, agreed_to_terms_at: serverTimestamp(), terms_version: '2026-12-24' }, merge);
    const { agreed_to_terms_at: at } = (await getDoc(mine)).data();
    expect(Math.abs(Date.parse(at) - Date.now())).toBeLessThan(60000);
  });

  it('cannot delete the user document: the delete-account function does that', async () => {
    await denied(deleteDoc(home(OWNER)));
    await expect(direct(OWNER, 'delete from public.user_documents')).rejects.toThrow('permission denied');
  });

  it.each(SUB_DOCUMENTS)('reads, lists, writes and deletes in %s', async (name, id, data) => {
    const db = as(OWNER);
    expect((await getDoc(doc(db, 'users', OWNER, name, id))).data()).toEqual(data);
    await setDoc(doc(db, 'users', OWNER, name, id), data, merge);
    await setDoc(doc(db, 'users', OWNER, name, `${id}-new`), data);
    expect((await getDocs(collection(db, 'users', OWNER, name))).size).toBe(2);
    await deleteDoc(doc(db, 'users', OWNER, name, id));
    expect((await getDocs(collection(db, 'users', OWNER, name))).docs.map(d => d.id)).toEqual([`${id}-new`]);
  });
});

describe('the fields of the user document', () => {
  it.each(Object.entries(FIELDS))('takes %s only in its own type', async (field, [right, wrong]) => {
    await setDoc(home(OWNER), { [field]: right }, merge);
    await denied(setDoc(home(OWNER), { [field]: wrong }, merge));
    const mine = doc(as(NEWCOMER), 'users', NEWCOMER);
    await denied(setDoc(mine, { [field]: wrong }));
    await setDoc(mine, { [field]: right });
  });

  it('takes all of them in one write, also in a transaction', async () => {
    const all = Object.fromEntries(Object.entries(FIELDS).map(([field, [right]]) => [field, right]));
    await setDoc(home(OWNER), all, merge);
    await runTransaction(as(OWNER), async (transaction) => {
      await transaction.get(home(OWNER));
      transaction.set(home(OWNER), { ...all, lastUpdated: 2 }, merge);
    });
    expect((await getDoc(home(OWNER))).data().lastUpdated).toBe(2);
  });

  it('still saves an older document that has fields of another shape', async () => {
    const older = Object.fromEntries(Object.entries(FIELDS).map(([field, [, wrong]]) => [field, wrong]));
    // The import stores it as it is
    await requestAs(pg, { role: 'service_role' }, tx => tx.query(
      'update public.user_documents set data = $1, version = 1 where user_id = $2', [{ ...older, dailyNotes: { [DAY]: 'text' }, theme: 'old' }, OWNER]));

    await setDoc(home(OWNER), { goals: [{ id: 'g' }] }, merge);
    await setDoc(home(OWNER), { notes: [{ id: 'n' }], notesMigratedAt: 1 }, merge);
    await denied(setDoc(home(OWNER), { logs: 'x' }, merge));
    expect((await getDoc(home(OWNER))).data()).toMatchObject({ dailyNotes: { [DAY]: 'text' }, theme: 'old', reminders: {} });
  });

  it('lets a field go, and lets through one it does not know', async () => {
    await setDoc(home(OWNER), { somethingNew: 1 });
    expect((await getDoc(home(OWNER))).data()).toEqual({ somethingNew: 1 });
  });
});

describe('sub-collections the app does not use', () => {
  it('are closed for writing, and what is there stays readable for its owner', async () => {
    await pg.query("insert into public.user_subdocuments values ($1, 'files', 'one', '{\"a\": 1}')", [OWNER]);
    const file = (who, id = 'one') => doc(as(who), 'users', OWNER, 'files', id);
    await denied(setDoc(file(OWNER), { a: 2 }));
    await denied(setDoc(file(OWNER, 'new'), { a: 1 }));
    await denied(deleteDoc(file(OWNER)));
    expect((await getDoc(file(OWNER))).data()).toEqual({ a: 1 });
    await denied(getDoc(file(STRANGER)));
  });

  it('cannot be reached by moving a document', async () => {
    await expect(direct(OWNER, "update public.user_subdocuments set collection = 'files'")).rejects.toThrow('row-level security');
  });
});

describe.each([['another user', STRANGER], ['a signed-out visitor', null]])('%s', (_name, who) => {
  it('cannot read, change or delete the user document', async () => {
    await denied(getDoc(home(who)));
    await denied(setDoc(home(who), { goals: [] }, merge));
    await denied(setDoc(doc(as(who), 'users', NEWCOMER), { goals: [] }));
    await denied(deleteDoc(home(who)));
  });

  it.each(SUB_DOCUMENTS)('cannot read, list, write or delete in %s', async (name, id, data) => {
    const db = as(who);
    await denied(getDoc(doc(db, 'users', OWNER, name, id)));
    await denied(getDocs(collection(db, 'users', OWNER, name)));
    await denied(setDoc(doc(db, 'users', OWNER, name, id), data, merge));
    await denied(setDoc(doc(db, 'users', OWNER, name, `${id}-new`), data));
    await denied(deleteDoc(doc(db, 'users', OWNER, name, id)));
  });

  it('gets nothing straight from the tables either', async () => {
    for (const table of ['user_documents', 'user_subdocuments']) {
      const rows = await direct(who, `select * from public.${table}`).then(result => result.rows, error => error.message);
      expect(rows).toEqual(who ? [] : `permission denied for table ${table}`);
      const changed = await direct(who, `update public.${table} set data = '{}' returning 1`).then(result => result.rows, error => error.message);
      expect(changed).toEqual(who ? [] : `permission denied for table ${table}`);
    }
    await expect(direct(who, `insert into public.user_documents (user_id) values ('${NEWCOMER}')`)).rejects.toThrow();
    expect(await stored('select data from public.user_documents')).toEqual([{ data: { agreed_to_terms: true, goals: [] } }]);
  });
});

describe('the feature flags', () => {
  const flags = (metadata, name = 'feature_flags') => doc(createFakeClient(pg, { claims: metadata && claims(BOSS, metadata) }), 'system_config', name);
  const admin = () => flags({ admin: true });

  it('are read by anyone, also before sign in', async () => {
    await setDoc(admin(), { goals: false }, merge);
    expect((await getDoc(flags(null))).data()).toEqual({ goals: false });
  });

  it('are created and changed by an admin, also a flag nobody has seen before', async () => {
    await setDoc(admin(), { goals: false }, merge);
    await setDoc(admin(), { goals: true, brandNew: false }, merge);
    expect((await getDoc(admin())).data()).toEqual({ goals: true, brandNew: false });
  });

  it('are changed by nobody else', async () => {
    await setDoc(admin(), { goals: true }, merge);
    for (const metadata of [null, {}, { admin: 'true' }, { admin: false }]) await denied(setDoc(flags(metadata), { goals: false }, merge));
    const pretender = { ...claims(BOSS), user_metadata: { admin: true } };
    await denied(setDoc(doc(createFakeClient(pg, { claims: pretender }), 'system_config', 'feature_flags'), { goals: false }, merge));
    expect((await getDoc(admin())).data()).toEqual({ goals: true });
  });

  it('take only true and false, and are never deleted', async () => {
    for (const value of ['no', 0, null, { on: true }]) await denied(setDoc(admin(), { goals: value }, merge));
    await denied(deleteDoc(admin()));
  });

  it('give an admin no other access', async () => {
    await denied(setDoc(flags({ admin: true }, 'other'), { a: true }));
    await denied(getDoc(doc(createFakeClient(pg, { claims: claims(BOSS, { admin: true }) }), 'users', OWNER)));
  });
});

it('deleting the sign-in record takes every document with it, in one step', async () => {
  await pg.query('insert into auth.users values ($1)', ['55555555-5555-4555-8555-555555555555']);
  await pg.query("insert into public.user_documents (user_id) values ('55555555-5555-4555-8555-555555555555')");
  await pg.query("insert into public.user_subdocuments (user_id, collection, id) values ('55555555-5555-4555-8555-555555555555', 'notes', 'x')");
  await pg.query("delete from auth.users where id = '55555555-5555-4555-8555-555555555555'");
  expect(await stored("select 1 from public.user_documents where user_id::text like '5555%'")).toEqual([]);
  expect(await stored("select 1 from public.user_subdocuments where user_id::text like '5555%'")).toEqual([]);
});
