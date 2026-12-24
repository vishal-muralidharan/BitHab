import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const calls = [];
const state = {
  apps: [],
  verifyIdToken: vi.fn(),
  deleteUser: vi.fn(),
  recursiveDelete: vi.fn(),
  docDelete: vi.fn(),
  hasRecursiveDelete: true,
};

vi.mock('firebase-admin/app', () => ({
  getApps: () => state.apps,
  getApp: () => ({}),
  initializeApp: vi.fn(() => {
    state.apps.push({});
    return {};
  }),
  cert: vi.fn((c) => c),
}));

const sentry = vi.hoisted(() => ({ sendLog: vi.fn(), flushLogs: vi.fn(async () => {}) }));
vi.mock('../../netlify/lib/sentry.js', () => sentry);

vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    verifyIdToken: (...a) => state.verifyIdToken(...a),
    deleteUser: (...a) => state.deleteUser(...a),
  }),
}));

vi.mock('firebase-admin/firestore', () => ({
  getFirestore: () => {
    const fs = {
      doc: vi.fn((p) => ({ path: p, delete: (...a) => state.docDelete(...a) })),
    };
    if (state.hasRecursiveDelete) fs.recursiveDelete = (...a) => state.recursiveDelete(...a);
    return fs;
  },
}));

const { initializeApp, cert } = await import('firebase-admin/app');
const adminMock = { initializeApp, credential: { cert } };
const { handler } = await import('../../netlify/functions/delete-account.js');

const ENV_KEYS = ['FIREBASE_SERVICE_ACCOUNT', 'FIREBASE_SERVICE_ACCOUNT_KEY'];
const savedEnv = {};

// Fake values with the three keys the function requires; none of them is a real credential
const fakeAccount = { project_id: 'test-project', client_email: 'fake@example.test', private_key: 'not-a-key' };

const post = (headers = { authorization: 'Bearer good-token' }) => ({ httpMethod: 'POST', headers });
const parse = (res) => JSON.parse(res.body);

describe('delete-account function', () => {
  beforeEach(() => {
    for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
    // A fake, test-only service account: the admin SDK is mocked, so it is never used for real
    process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify(fakeAccount);
    delete process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    adminMock.initializeApp.mockClear();
    sentry.sendLog.mockClear();
    sentry.flushLogs.mockClear();
    adminMock.credential.cert.mockClear();
    calls.length = 0;
    state.apps = [];
    state.hasRecursiveDelete = true;
    state.verifyIdToken.mockReset().mockResolvedValue({ uid: 'user-1', auth_time: Math.floor(Date.now() / 1000) });
    state.deleteUser.mockReset().mockImplementation(async () => { calls.push('deleteUser'); });
    state.recursiveDelete.mockReset().mockImplementation(async () => { calls.push('recursiveDelete'); });
    state.docDelete.mockReset().mockImplementation(async () => { calls.push('docDelete'); });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
  });

  it('returns 500 "Server is not configured" when no service account is set, without calling Firebase', async () => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT;

    const res = await handler(post());

    expect(res.statusCode).toBe(500);
    expect(parse(res).error).toBe('Server is not configured');
    expect(adminMock.initializeApp).not.toHaveBeenCalled();
    expect(state.verifyIdToken).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it('returns 500 "Server is not configured" when the service account is not valid JSON, and does not log it', async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT = '{not valid json SECRET-VALUE';

    const res = await handler(post());

    expect(res.statusCode).toBe(500);
    expect(parse(res).error).toBe('Server is not configured');
    expect(adminMock.initializeApp).not.toHaveBeenCalled();
    expect(JSON.stringify(console.error.mock.calls)).not.toContain('SECRET-VALUE');
    expect(calls).toEqual([]);
  });

  it('returns 500 when the credential is rejected by the SDK', async () => {
    adminMock.credential.cert.mockImplementationOnce(() => {
      throw new Error('Invalid service account');
    });

    const res = await handler(post());

    expect(res.statusCode).toBe(500);
    expect(parse(res).error).toBe('Server is not configured');
    expect(state.verifyIdToken).not.toHaveBeenCalled();
  });

  it('initialises the admin app with the configured credential and no default-credentials fallback', async () => {
    const res = await handler(post());

    expect(res.statusCode).toBe(200);
    expect(adminMock.initializeApp).toHaveBeenCalledTimes(1);
    expect(adminMock.initializeApp.mock.calls[0][0]).toHaveProperty('credential');
  });

  it.each(['project_id', 'client_email', 'private_key'])(
    'returns 500 without calling Firebase when %s is missing, and logs only the key name',
    async (key) => {
      process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ ...fakeAccount, private_key: 'SECRET-VALUE', [key]: undefined });

      const res = await handler(post());

      expect(res.statusCode).toBe(500);
      expect(parse(res).error).toBe('Server is not configured');
      expect(adminMock.initializeApp).not.toHaveBeenCalled();
      expect(calls).toEqual([]);
      const logged = JSON.stringify(console.error.mock.calls);
      expect(logged).toContain(key);
      expect(logged).not.toContain('SECRET-VALUE');
    }
  );

  it('returns 500 when the service account is JSON but not an object', async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT = 'null';

    const res = await handler(post());

    expect(res.statusCode).toBe(500);
    expect(adminMock.initializeApp).not.toHaveBeenCalled();
  });

  it('still accepts the old variable name for now, with a deprecation warning', async () => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT;
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY = JSON.stringify(fakeAccount);

    const res = await handler(post());

    expect(res.statusCode).toBe(200);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('deprecated'));
  });

  it('prefers the new name and does not warn when it is set', async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY = '{broken';

    const res = await handler(post());

    expect(res.statusCode).toBe(200);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('keeps 401 for a token that fails verification when the server is configured', async () => {
    state.verifyIdToken.mockRejectedValue(new Error('bad token'));

    const res = await handler(post());

    expect(res.statusCode).toBe(401);
  });

  it('rejects non-POST requests with 405 and an Allow header', async () => {
    const res = await handler({ httpMethod: 'GET', headers: {} });
    expect(res.statusCode).toBe(405);
    expect(res.headers.Allow).toBe('POST');
    expect(state.verifyIdToken).not.toHaveBeenCalled();
  });

  it('rejects a missing Authorization header with 401', async () => {
    const res = await handler(post({}));
    expect(res.statusCode).toBe(401);
    expect(state.verifyIdToken).not.toHaveBeenCalled();
    expect(state.deleteUser).not.toHaveBeenCalled();
  });

  it('rejects a header that is not a Bearer token with 401', async () => {
    const res = await handler(post({ authorization: 'Basic abc' }));
    expect(res.statusCode).toBe(401);
    expect(state.deleteUser).not.toHaveBeenCalled();
  });

  it('rejects a token that fails verification with 401 and deletes nothing', async () => {
    state.verifyIdToken.mockRejectedValue(new Error('bad token'));
    const res = await handler(post());
    expect(res.statusCode).toBe(401);
    expect(state.recursiveDelete).not.toHaveBeenCalled();
    expect(state.deleteUser).not.toHaveBeenCalled();
  });

  it('accepts a capitalised Authorization header', async () => {
    const res = await handler(post({ Authorization: 'Bearer good-token' }));
    expect(res.statusCode).toBe(200);
    expect(state.verifyIdToken).toHaveBeenCalledWith('good-token', true);
  });

  it('deletes the user data first, then the Auth user, and returns 200', async () => {
    const res = await handler(post());
    expect(res.statusCode).toBe(200);
    expect(parse(res).success).toBe(true);
    expect(calls).toEqual(['recursiveDelete', 'deleteUser']);
    expect(state.recursiveDelete.mock.calls[0][0].path).toBe('users/user-1');
    expect(state.deleteUser).toHaveBeenCalledWith('user-1');
  });

  it('checks for a revoked token and accepts a fresh sign-in', async () => {
    const res = await handler(post());
    expect(res.statusCode).toBe(200);
    expect(state.verifyIdToken).toHaveBeenCalledWith('good-token', true);
  });

  it('returns 401 reauth-required when the last sign-in is 10 minutes old, and deletes nothing', async () => {
    state.verifyIdToken.mockResolvedValue({ uid: 'user-1', auth_time: Math.floor(Date.now() / 1000) - 600 });
    const res = await handler(post());
    expect(res.statusCode).toBe(401);
    expect(parse(res).error).toBe('reauth-required');
    expect(calls).toEqual([]);
  });

  it('returns 401 reauth-required when the token has no auth_time', async () => {
    state.verifyIdToken.mockResolvedValue({ uid: 'user-1' });
    const res = await handler(post());
    expect(res.statusCode).toBe(401);
    expect(parse(res).error).toBe('reauth-required');
    expect(calls).toEqual([]);
  });

  it('returns 401 for a revoked token and deletes nothing', async () => {
    state.verifyIdToken.mockRejectedValue(Object.assign(new Error('revoked'), { code: 'auth/id-token-revoked' }));
    const res = await handler(post());
    expect(res.statusCode).toBe(401);
    expect(calls).toEqual([]);
  });

  it('returns 500 and keeps the Auth user when the Firestore data cannot be erased', async () => {
    state.recursiveDelete.mockRejectedValue(new Error('firestore down'));
    const res = await handler(post());
    expect(res.statusCode).toBe(500);
    expect(parse(res).error).toBe('Could not erase your data. Your account was not deleted. Please try again.');
    expect(state.deleteUser).not.toHaveBeenCalled();
  });

  it('returns 200 when the data and the Auth user are both deleted', async () => {
    const res = await handler(post());
    expect(res.statusCode).toBe(200);
    expect(parse(res).success).toBe(true);
    expect(calls).toEqual(['recursiveDelete', 'deleteUser']);
  });

  const events = (method) => console[method].mock.calls.map(([line]) => JSON.parse(line));

  it('logs a deletion as JSON lines that carry a hash, not the uid', async () => {
    await handler(post());

    const logged = events('info');
    expect(logged.map((e) => e.event)).toEqual(['data-deleted', 'auth-user-deleted']);
    expect(logged[0].user).toMatch(/^[0-9a-f]{16}$/);
    expect(logged[1].user).toBe(logged[0].user);
    expect(JSON.stringify(logged)).not.toContain('user-1');
  });

  it('logs a failure with the error code only, never its message', async () => {
    state.recursiveDelete.mockRejectedValue(Object.assign(new Error('no access to users/user-1'), { code: 'permission-denied' }));

    await handler(post());

    expect(events('error')).toEqual([
      { level: 'error', event: 'data-delete-failed', user: expect.stringMatching(/^[0-9a-f]{16}$/), error: 'permission-denied' },
    ]);
    expect(JSON.stringify(console.error.mock.calls)).not.toContain('user-1');
  });

  it('sends each log line and flushes before it answers, on success and on failure', async () => {
    await handler(post());
    expect(sentry.sendLog.mock.calls.map(([level, event]) => [level, event])).toEqual([
      ['info', 'data-deleted'],
      ['info', 'auth-user-deleted'],
    ]);
    expect(sentry.flushLogs).toHaveBeenCalledTimes(1);

    state.recursiveDelete.mockRejectedValue(new Error('firestore down'));
    await handler(post());
    expect(sentry.sendLog).toHaveBeenLastCalledWith('error', 'data-delete-failed', expect.any(Object));
    expect(sentry.flushLogs).toHaveBeenCalledTimes(2);
  });

  it('returns 500 when the Auth user cannot be deleted after the data was erased', async () => {
    state.deleteUser.mockRejectedValue(new Error('auth down'));
    const res = await handler(post());
    expect(res.statusCode).toBe(500);
    expect(parse(res).error).toMatch(/data was erased/);
    expect(calls).toContain('recursiveDelete');
  });
});
