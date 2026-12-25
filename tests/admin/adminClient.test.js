import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ listener: null }));
vi.mock('firebase/app', () => ({ initializeApp: vi.fn(() => ({})) }));
vi.mock('firebase/auth', () => ({
  browserSessionPersistence: 'session',
  initializeAuth: vi.fn(() => ({})),
  onIdTokenChanged: vi.fn((_, next) => {
    auth.listener = next;
    return vi.fn();
  }),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  connectAuthEmulator: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  connectFirestoreEmulator: vi.fn(),
  doc: vi.fn((_, ...path) => path.join('/')),
  getFirestore: vi.fn(() => ({})),
  onSnapshot: vi.fn(),
  runTransaction: vi.fn(),
}));

vi.mock('../../src/config/firebase', () => ({ firebaseConfig: { projectId: 'p' } }));

import { initializeApp } from 'firebase/app';
import { initializeAuth } from 'firebase/auth';
import { onSnapshot, runTransaction } from 'firebase/firestore';
import { createAdminClient } from '../../src/admin/adminClient';
import { DEFAULT_FEATURE_FLAGS } from '../../src/utils/featureFlags';

const user = (claims) => ({ email: 'a@example.com', getIdTokenResult: async () => ({ claims }) });
let client;
beforeEach(() => {
  client = createAdminClient({});
});

describe('admin client', () => {
  it('has its own Firebase app and a session that ends with the tab', () => {
    expect(initializeApp).toHaveBeenCalledWith(expect.anything(), 'admin');
    expect(initializeAuth).toHaveBeenCalledWith(expect.anything(), { persistence: 'session' });
  });

  it.each([
    ['admin', { admin: true }],
    ['denied', {}],
    ['denied', { admin: 'true' }],
  ])('gives the session %s for the claims %o', async (status, claims) => {
    const next = vi.fn();
    client.onSession(next);
    await auth.listener(user(claims));
    expect(next).toHaveBeenLastCalledWith({ status, email: 'a@example.com' });
  });

  it('stays signed out when the sign out comes before the claim is read', async () => {
    const next = vi.fn();
    client.onSession(next);
    const pending = auth.listener(user({ admin: true }));
    await auth.listener(null);
    await pending;
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith({ status: 'signedOut' });
  });

  it('reads the saved flags on top of the defaults', () => {
    const next = vi.fn();
    client.onFlags(next, vi.fn());
    vi.mocked(onSnapshot).mock.calls.at(-1)[1]({ exists: () => true, data: () => ({ lists: false, goals: 'yes', other: true }) });
    expect(next).toHaveBeenCalledWith({ ...DEFAULT_FEATURE_FLAGS, lists: false });
  });

  it('merges a change into the document the app reads', async () => {
    const set = vi.fn();
    vi.mocked(runTransaction).mockImplementation(async (_, run) => run({ set }));
    await client.saveFlags({ lists: false });
    expect(set).toHaveBeenCalledWith('system_config/feature_flags', { lists: false }, { merge: true });
  });

  it('refuses a flag that is not listed, and passes on a failed write', async () => {
    vi.mocked(runTransaction).mockRejectedValue(new Error('permission-denied'));
    await expect(client.saveFlags({ nope: true })).rejects.toThrow('Unknown feature flag: nope');
    expect(runTransaction).not.toHaveBeenCalled();
    await expect(client.saveFlags({ lists: false })).rejects.toThrow('permission-denied');
  });
});
