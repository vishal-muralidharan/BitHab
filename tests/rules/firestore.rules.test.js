import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';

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
