import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const sentry = vi.hoisted(() => ({
  init: vi.fn(),
  captureMessage: vi.fn(),
  flush: vi.fn(async () => true),
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('@sentry/node', () => sentry);

const load = async () => {
  vi.resetModules();
  return import('../../netlify/lib/sentry.js');
};

describe('function reports to Sentry', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllEnvs());

  it('does nothing without SENTRY_DSN', async () => {
    vi.stubEnv('SENTRY_DSN', '');
    const { sendLog, flushLogs } = await load();

    sendLog('error', 'data-delete-failed', { error: 'permission-denied' });
    await flushLogs();

    expect(sentry.init).not.toHaveBeenCalled();
    expect(sentry.logger.error).not.toHaveBeenCalled();
    expect(sentry.flush).not.toHaveBeenCalled();
  });

  describe('with SENTRY_DSN', () => {
    beforeEach(() => vi.stubEnv('SENTRY_DSN', 'https://abc123@o1.ingest.example.test/42'));

    it('sends a log line without the user hash', async () => {
      const { sendLog } = await load();
      sendLog('info', 'data-deleted', { user: '0123456789abcdef' });

      expect(sentry.logger.info).toHaveBeenCalledWith('data-deleted', { runtime: 'function' });
      expect(sentry.captureMessage).not.toHaveBeenCalled();
    });

    it('also raises an issue for a server failure', async () => {
      const { sendLog } = await load();
      sendLog('error', 'data-delete-failed', { user: '0123456789abcdef', error: 'permission-denied' });

      expect(sentry.captureMessage).toHaveBeenCalledWith('data-delete-failed', {
        level: 'error',
        tags: { runtime: 'function', error: 'permission-denied' },
      });
    });

    it('raises no issue for a rejected token: anyone can send one', async () => {
      const { sendLog } = await load();
      sendLog('error', 'token-rejected', { error: 'auth/argument-error' });

      expect(sentry.logger.error).toHaveBeenCalled();
      expect(sentry.captureMessage).not.toHaveBeenCalled();
    });

    it('collects no request or user data', async () => {
      await load();
      expect(sentry.init.mock.calls[0][0]).toMatchObject({
        defaultIntegrations: false,
        dataCollection: { userInfo: false, cookies: false, httpBodies: [], stackFrameVariables: false },
      });
    });

    it('never throws when Sentry fails', async () => {
      const { sendLog, flushLogs } = await load();
      sentry.logger.error.mockImplementationOnce(() => { throw new Error('sentry down'); });
      sentry.flush.mockRejectedValueOnce(new Error('sentry down'));

      expect(() => sendLog('error', 'data-delete-failed')).not.toThrow();
      await expect(flushLogs()).resolves.toBeUndefined();
    });
  });
});
