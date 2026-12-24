import { describe, it, expect, vi, afterEach } from 'vitest';
import { logError, reportError, setErrorReporter, registerGlobalErrorHandlers } from '../../src/utils/reportError';

// jsdom has no PromiseRejectionEvent, so a plain event carries the reason
const eventWith = (type, fields) => Object.assign(new Event(type), fields);

describe('reportError', () => {
  afterEach(() => setErrorReporter());

  it('does nothing until a reporter is set', () => {
    expect(() => reportError(new Error('lost'))).not.toThrow();
  });

  it('hands the error and its context to the reporter', () => {
    const send = vi.fn();
    setErrorReporter(send);
    const err = new Error('save failed');

    reportError(err, { source: 'test' });

    expect(send).toHaveBeenCalledWith(err, { source: 'test' });
  });

  it('does not throw when the reporter itself fails', () => {
    setErrorReporter(() => { throw new Error('provider down'); });
    expect(() => reportError(new Error('save failed'))).not.toThrow();
  });

  it('calls the reporter for an unhandled rejection and for an uncaught error', () => {
    const send = vi.fn();
    setErrorReporter(send);
    const target = new EventTarget();
    registerGlobalErrorHandlers(target);
    const reason = new Error('rejected');
    const error = new Error('uncaught');

    target.dispatchEvent(eventWith('unhandledrejection', { reason }));
    target.dispatchEvent(eventWith('error', { error }));

    expect(send.mock.calls).toEqual([
      [reason, { source: 'unhandledrejection' }],
      [error, { source: 'window.onerror' }],
    ]);
  });

  it('logError writes to the console and hands the error to the reporter', () => {
    const send = vi.fn();
    setErrorReporter(send);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const err = new Error('load failed');

    logError('Error loading goals:', err);

    expect(log).toHaveBeenCalledWith('Error loading goals:', err);
    expect(send).toHaveBeenCalledWith(err, { source: 'Error loading goals' });
    log.mockRestore();
  });

  it('listens on the window by default', () => {
    const send = vi.fn();
    setErrorReporter(send);
    const add = vi.spyOn(window, 'addEventListener').mockImplementation(() => {});

    registerGlobalErrorHandlers();

    expect(add.mock.calls.map(([type]) => type)).toEqual(['error', 'unhandledrejection']);
    add.mockRestore();
  });
});
