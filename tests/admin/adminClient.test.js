import { beforeEach, describe, expect, it, vi } from 'vitest';

const supabase = vi.hoisted(() => ({ listener: null, unsubscribe: vi.fn(), client: null }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => {
    supabase.client = {
      auth: {
        onAuthStateChange: vi.fn((next) => {
          supabase.listener = next;
          return { data: { subscription: { unsubscribe: supabase.unsubscribe } } };
        }),
      },
    };
    return supabase.client;
  }),
}));
vi.mock('../../src/config/supabase', () => ({ supabaseConfig: { url: 'https://p.example.test', key: 'public' } }));

import { createClient } from '@supabase/supabase-js';
import { onSnapshot, runTransaction } from '../../src/api/documents';
import { signInWithEmailAndPassword } from '../../src/api/auth';
import { createAdminClient } from '../../src/admin/adminClient';
import { DEFAULT_FEATURE_FLAGS } from '../../src/utils/featureFlags';

const session = (app_metadata, user_metadata) => ({ user: { id: 'u', email: 'a@example.com', app_metadata, user_metadata } });
let client;
beforeEach(() => {
  vi.clearAllMocks();
  client = createAdminClient();
});

describe('admin client', () => {
  it('has its own session, which ends with the tab', () => {
    expect(createClient).toHaveBeenCalledWith('https://p.example.test', 'public', {
      auth: { storageKey: 'bithab-admin-auth', storage: window.sessionStorage, detectSessionInUrl: false },
    });
  });

  it.each([
    ['admin', { admin: true }, {}],
    ['denied', {}, {}],
    ['denied', { admin: 'true' }, {}],
    ['denied', {}, { admin: true }],
  ])('gives the session %s for %o and the own data %o', (status, app, own) => {
    const next = vi.fn();
    client.onSession(next);
    supabase.listener('SIGNED_IN', session(app, own));
    expect(next).toHaveBeenLastCalledWith({ status, email: 'a@example.com' });
    supabase.listener('SIGNED_OUT', null);
    expect(next).toHaveBeenLastCalledWith({ status: 'signedOut' });
  });

  it('signs in with its own client, and stops listening', async () => {
    await client.signIn('a@example.com', 'pw');
    expect(signInWithEmailAndPassword).toHaveBeenCalledWith(expect.objectContaining({ client: supabase.client }), 'a@example.com', 'pw');
    client.onSession(vi.fn())();
    expect(supabase.unsubscribe).toHaveBeenCalled();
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
    expect(set).toHaveBeenCalledWith(expect.objectContaining({ path: 'system_config/feature_flags' }), { lists: false }, { merge: true });
  });

  it('refuses a flag that is not listed, and passes on a failed write', async () => {
    vi.mocked(runTransaction).mockRejectedValue(new Error('permission-denied'));
    await expect(client.saveFlags({ nope: true })).rejects.toThrow('Unknown feature flag: nope');
    expect(runTransaction).not.toHaveBeenCalled();
    await expect(client.saveFlags({ lists: false })).rejects.toThrow('permission-denied');
  });
});
