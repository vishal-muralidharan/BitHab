import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const supabase = vi.hoisted(() => ({ createClient: vi.fn(), getUser: vi.fn(), deleteUser: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({ createClient: supabase.createClient }));
const sentry = vi.hoisted(() => ({ sendLog: vi.fn(), flushLogs: vi.fn(async () => {}) }));
vi.mock('../../api/_lib/sentry.js', () => sentry);

const { POST } = await import('../../api/delete-account.js');

const now = () => Math.floor(Date.now() / 1000);
const tokenWith = (claims) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
const signedIn = (secondsAgo) => tokenWith({ sub: 'user-1', iat: now(), amr: [{ method: 'password', timestamp: now() - secondsAgo }] });
const call = async (token = signedIn(10), headers = { authorization: `Bearer ${token}` }) => {
  const response = await POST({ headers: new Headers(headers) });
  return { status: response.status, body: await response.json() };
};
const events = (method) => console[method].mock.calls.map(([line]) => JSON.parse(line));

describe('delete-account function', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('SUPABASE_SECRET_KEY', 'SECRET-VALUE');
    supabase.createClient.mockReturnValue({ auth: { getUser: supabase.getUser, admin: { deleteUser: supabase.deleteUser } } });
    supabase.getUser.mockReset().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    supabase.deleteUser.mockReset().mockResolvedValue({ data: {}, error: null });
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('deletes the caller, and nobody else', async () => {
    const token = signedIn(10);
    expect(await call(token)).toMatchObject({ status: 200, body: { success: true } });
    expect(supabase.getUser).toHaveBeenCalledWith(token);
    expect(supabase.deleteUser.mock.calls).toEqual([['user-1']]);
    expect(supabase.createClient).toHaveBeenCalledWith('https://project.example.test', 'SECRET-VALUE', { auth: expect.objectContaining({ persistSession: false }) });
  });

  it.each([[{}], [{ authorization: 'Basic abc' }], [{ authorization: 'Bearer ' }]])('refuses a request without a token: %o', async (headers) => {
    expect((await call('', headers)).status).toBe(401);
    expect(supabase.createClient).not.toHaveBeenCalled();
  });

  it('refuses a token that Supabase does not accept, also one of a signed-out session', async () => {
    supabase.getUser.mockResolvedValue({ data: { user: null }, error: { code: 'session_not_found', message: 'gone' } });
    expect((await call()).status).toBe(401);
    expect(supabase.deleteUser).not.toHaveBeenCalled();
  });

  it.each([
    ['10 minutes old', () => signedIn(600)],
    ['not in the token', () => tokenWith({ sub: 'user-1', iat: now() })],
    ['an empty list', () => tokenWith({ amr: [] })],
    ['without a time', () => tokenWith({ amr: ['password'] })],
    ['not readable', () => 'opaque']
  ])('asks for a new sign-in when the last one is %s', async (_name, token) => {
    expect(await call(token())).toEqual({ status: 401, body: { error: 'reauth-required' } });
    expect(supabase.deleteUser).not.toHaveBeenCalled();
  });

  it('takes the latest of several sign-ins', async () => {
    const amr = [{ method: 'oauth', timestamp: now() - 9000 }, { method: 'password', timestamp: now() - 5 }];
    expect((await call(tokenWith({ amr }))).status).toBe(200);
  });

  it.each(['VITE_SUPABASE_URL', 'SUPABASE_SECRET_KEY'])('answers 500 when %s is missing, and logs only its name', async (name) => {
    vi.stubEnv(name, '');
    expect(await call()).toEqual({ status: 500, body: { error: 'Server is not configured' } });
    expect(events('error')).toEqual([{ level: 'error', event: 'admin-not-configured', missing: [name] }]);
    expect(JSON.stringify(console.error.mock.calls)).not.toContain('SECRET-VALUE');
  });

  it.each([
    ['answers with an error', () => supabase.deleteUser.mockResolvedValue({ error: { code: 'unexpected_failure', message: 'user-1' } })],
    ['throws', () => supabase.deleteUser.mockRejectedValue(new TypeError('user-1'))]
  ])('says that nothing was deleted when the delete %s, and logs no uid', async (_name, fail) => {
    fail();
    const { status, body } = await call();
    expect(status).toBe(500);
    expect(body.error).toBe('Could not erase your data. Your account was not deleted. Please try again.');
    expect(events('error')[0].event).toBe('account-delete-failed');
    expect(JSON.stringify(console.error.mock.calls)).not.toContain('user-1');
  });

  it('logs a deletion with a hash, and flushes before it answers', async () => {
    await call();
    expect(events('info')).toEqual([{ level: 'info', event: 'account-deleted', user: expect.stringMatching(/^[0-9a-f]{16}$/) }]);
    expect(sentry.sendLog).toHaveBeenCalledWith('info', 'account-deleted', expect.any(Object));
    expect(sentry.flushLogs).toHaveBeenCalledTimes(1);
  });
});
