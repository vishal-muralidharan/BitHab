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

vi.mock('firebase-admin', () => {
  const admin = {
    get apps() {
      return state.apps;
    },
    app: () => ({}),
    initializeApp: vi.fn(() => {
      state.apps.push({});
      return {};
    }),
    credential: { cert: vi.fn((c) => c) },
    auth: () => ({
      verifyIdToken: (...a) => state.verifyIdToken(...a),
      deleteUser: (...a) => state.deleteUser(...a),
    }),
    firestore: () => {
      const fs = {
        doc: vi.fn((p) => ({ path: p, delete: (...a) => state.docDelete(...a) })),
      };
      if (state.hasRecursiveDelete) fs.recursiveDelete = (...a) => state.recursiveDelete(...a);
      return fs;
    },
  };
  return { default: admin };
});

const { handler } = await import('../../netlify/functions/delete-account.js');

const post = (headers = { authorization: 'Bearer good-token' }) => ({ httpMethod: 'POST', headers });
const parse = (res) => JSON.parse(res.body);

describe('delete-account function', () => {
  beforeEach(() => {
    calls.length = 0;
    state.apps = [];
    state.hasRecursiveDelete = true;
    state.verifyIdToken.mockReset().mockResolvedValue({ uid: 'user-1', auth_time: Math.floor(Date.now() / 1000) });
    state.deleteUser.mockReset().mockImplementation(async () => { calls.push('deleteUser'); });
    state.recursiveDelete.mockReset().mockImplementation(async () => { calls.push('recursiveDelete'); });
    state.docDelete.mockReset().mockImplementation(async () => { calls.push('docDelete'); });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

  it('returns 500 when the Auth user cannot be deleted after the data was erased', async () => {
    state.deleteUser.mockRejectedValue(new Error('auth down'));
    const res = await handler(post());
    expect(res.statusCode).toBe(500);
    expect(parse(res).error).toMatch(/data was erased/);
    expect(calls).toContain('recursiveDelete');
  });
});
