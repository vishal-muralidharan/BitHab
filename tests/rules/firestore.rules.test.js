import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, deleteDoc, deleteField, doc, getDoc, getDocs, runTransaction, serverTimestamp, setDoc } from 'firebase/firestore';

const OWNER = 'owner-uid';
const HOME = `users/${OWNER}`;
const DAY = '2026-01-20';

// One document as the app writes it, for each place under the user document
const SUB_DOCUMENTS = {
  [`${HOME}/notes/${DAY}`]: { note: 'Text', content: 'Text', date: DAY, type: 'daily', favorite: false, updatedAt: 1 },
  [`${HOME}/generalNotes/note_1`]: { title: 'Idea', note: 'Text', content: 'Text', type: 'general', favorite: true, updatedAt: 1 },
  [`${HOME}/logs/${DAY}`]: { loggedSubActivityIds: ['gym'], lastUpdated: 1 },
  [`${HOME}/focusSessions/session_1`]: {
    userId: OWNER, startTime: new Date(0), endTime: new Date(60000), duration: 1, subject: 'Maths', goalId: null, deep: true,
    targetDuration: 25, completed: false, date: DAY, createdAt: serverTimestamp()
  }
};
const PLACES = Object.entries(SUB_DOCUMENTS);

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

let env;
let owner;
let stranger;
let visitor;

beforeAll(async () => {
  // Without the emulator this would look for a real project
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Run this with `npm run test:rules`, which starts the emulator.');
  env = await initializeTestEnvironment({ projectId: 'demo-bithab', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  owner = env.authenticatedContext(OWNER).firestore();
  stranger = env.authenticatedContext('someone-else').firestore();
  visitor = env.unauthenticatedContext().firestore();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, HOME), { agreed_to_terms: true, goals: [] });
    await Promise.all(PLACES.map(([path, data]) => setDoc(doc(db, path), data)));
  });
});

afterAll(() => env?.cleanup());

describe('the owner', () => {
  it('reads and changes the user document', async () => {
    await assertSucceeds(getDoc(doc(owner, HOME)));
    await assertSucceeds(setDoc(doc(owner, HOME), { goals: [{ id: 'g1', name: 'Goal' }], lastUpdated: 1 }, { merge: true }));
  });

  it('creates the user document on the first sign-in', async () => {
    const newcomer = env.authenticatedContext('newcomer').firestore();
    await assertSucceeds(getDoc(doc(newcomer, 'users/newcomer')));
    await assertSucceeds(setDoc(doc(newcomer, 'users/newcomer'), { agreed_to_terms: true, agreed_to_terms_at: serverTimestamp(), terms_version: '2026-12-24' }, { merge: true }));
  });

  it('cannot delete the user document: the delete-account function does that', async () => {
    await assertFails(deleteDoc(doc(owner, HOME)));
  });

  it.each(PLACES)('reads, lists, writes and deletes %s', async (path, data) => {
    await assertSucceeds(getDoc(doc(owner, path)));
    await assertSucceeds(getDocs(collection(owner, path.split('/').slice(0, 3).join('/'))));
    await assertSucceeds(setDoc(doc(owner, path), data, { merge: true }));
    await assertSucceeds(setDoc(doc(owner, `${path}-new`), data));
    await assertSucceeds(deleteDoc(doc(owner, path)));
  });
});

describe('the fields of the user document', () => {
  it.each(Object.entries(FIELDS))('takes %s only in its own type', async (field, [right, wrong]) => {
    await assertSucceeds(setDoc(doc(owner, HOME), { [field]: right }, { merge: true }));
    await assertFails(setDoc(doc(owner, HOME), { [field]: wrong }, { merge: true }));

    const newcomer = env.authenticatedContext('newcomer').firestore();
    await assertFails(setDoc(doc(newcomer, 'users/newcomer'), { [field]: wrong }));
    await assertSucceeds(setDoc(doc(newcomer, 'users/newcomer'), { [field]: right }));
  });

  it('takes all of them in one write, also in a transaction', async () => {
    const all = Object.fromEntries(Object.entries(FIELDS).map(([field, [right]]) => [field, right]));
    await assertSucceeds(setDoc(doc(owner, HOME), all, { merge: true }));
    await assertSucceeds(runTransaction(owner, async (transaction) => {
      await transaction.get(doc(owner, HOME));
      transaction.set(doc(owner, HOME), { ...all, lastUpdated: 2 }, { merge: true });
    }));
  });

  it('still saves an older document that has fields of another shape', async () => {
    const older = Object.fromEntries(Object.entries(FIELDS).map(([field, [, wrong]]) => [field, wrong]));
    await env.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), HOME), { ...older, dailyNotes: { [DAY]: 'text' }, theme: 'old' }));

    await assertSucceeds(setDoc(doc(owner, HOME), { goals: [{ id: 'g' }] }, { merge: true }));
    // The app turns the old shape into the new one
    await assertSucceeds(setDoc(doc(owner, HOME), { notes: [{ id: 'n' }], notesMigratedAt: 1 }, { merge: true }));
    await assertFails(setDoc(doc(owner, HOME), { logs: 'x' }, { merge: true }));
  });

  it('lets a field go, and lets through one it does not know', async () => {
    await assertSucceeds(setDoc(doc(owner, HOME), { goals: deleteField() }, { merge: true }));
    await assertSucceeds(setDoc(doc(owner, HOME), { somethingNew: 1 }, { merge: true }));
  });
});

describe('sub-collections the app does not use', () => {
  it.each([`${HOME}/files/one`, `${HOME}/notes/${DAY}/deeper/one`])('are closed for writing: %s', async (path) => {
    await env.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), path), { a: 1 }));
    await assertFails(setDoc(doc(owner, path), { a: 2 }));
    await assertFails(setDoc(doc(owner, `${path}-new`), { a: 1 }));
    await assertFails(deleteDoc(doc(owner, path)));
    // What is there stays readable for its owner
    await assertSucceeds(getDoc(doc(owner, path)));
    await assertFails(getDoc(doc(stranger, path)));
  });
});

describe.each([['another user', () => stranger], ['a signed-out visitor', () => visitor]])('%s', (_who, db) => {
  it('cannot read, change or delete the user document', async () => {
    await assertFails(getDoc(doc(db(), HOME)));
    await assertFails(setDoc(doc(db(), HOME), { goals: [] }, { merge: true }));
    await assertFails(setDoc(doc(db(), 'users/not-there-yet'), { goals: [] }));
    await assertFails(deleteDoc(doc(db(), HOME)));
  });

  it.each(PLACES)('cannot read, list, write or delete %s', async (path, data) => {
    await assertFails(getDoc(doc(db(), path)));
    await assertFails(getDocs(collection(db(), path.split('/').slice(0, 3).join('/'))));
    await assertFails(setDoc(doc(db(), path), data, { merge: true }));
    await assertFails(setDoc(doc(db(), `${path}-new`), data));
    await assertFails(deleteDoc(doc(db(), path)));
  });
});

describe('everything else', () => {
  it('is closed, also to a signed-in user', async () => {
    await assertFails(getDocs(collection(owner, 'users')));
    await assertFails(getDocs(collectionGroup(owner, 'notes')));
    await assertFails(getDoc(doc(owner, 'settings/app')));
    await assertFails(setDoc(doc(owner, 'settings/app'), { open: true }));
  });
});

describe('the feature flags', () => {
  const FLAGS = 'system_config/feature_flags';
  const merge = { merge: true };
  const admin = () => doc(env.authenticatedContext('boss', { admin: true }).firestore(), FLAGS);

  it('are read by anyone, also before sign in', async () => {
    await assertSucceeds(getDoc(doc(visitor, FLAGS)));
  });

  it('are created and changed by an admin, also a flag the rules have never seen', async () => {
    await assertSucceeds(setDoc(admin(), { goals: false }, merge));
    await assertSucceeds(setDoc(admin(), { goals: true, brandNew: false }, merge));
  });

  it('are changed by nobody else', async () => {
    await assertFails(setDoc(doc(visitor, FLAGS), { goals: false }, merge));
    await assertFails(setDoc(doc(owner, FLAGS), { goals: false }, merge));
    await assertFails(setDoc(doc(env.authenticatedContext('eve', { admin: 'true' }).firestore(), FLAGS), { goals: false }, merge));
  });

  it('take only true and false, and are never deleted', async () => {
    for (const value of ['no', 0, null, { on: true }]) await assertFails(setDoc(admin(), { goals: value }, merge));
    await assertSucceeds(setDoc(admin(), { goals: false }, merge));
    await assertFails(deleteDoc(admin()));
  });

  it('give an admin no other access', async () => {
    const db = env.authenticatedContext('boss', { admin: true }).firestore();
    await assertFails(setDoc(doc(db, 'system_config/other'), { a: true }));
    await assertFails(getDoc(doc(db, HOME)));
  });
});
