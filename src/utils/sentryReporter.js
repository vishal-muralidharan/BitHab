/**
 * Sends client errors to Sentry, without personal data. Used only when SENTRY_DSN is set at build time.
 * The Sentry code loads on the first error, so a visit without errors never contacts Sentry.
 */

/** Failures that come from the user or the network, not from a bug. */
const EXPECTED_CODES = new Set([
  'unavailable',
  'auth/network-request-failed',
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/wrong-password',
  'auth/invalid-credential',
]);

/** Firebase messages can hold a document path with the uid, and JSON parse messages quote the text they read. */
export function scrubText(text) {
  return String(text)
    .replace(/\busers\/[^\s)"',]+/g, 'users/[removed]')
    .replace(/[^\s@"'()<>]+@[^\s@"'()<>]+\.[^\s@"'()<>]+/g, '[email]')
    .replace(/"[^"]*"/g, '"[removed]"');
}

/** Build the event from named fields only, so a field that a later SDK version adds is not sent by accident. */
function keepSafeFields(event) {
  const { event_id, timestamp, platform, level, environment, sdk, tags, debug_meta } = event;
  return {
    event_id, timestamp, platform, level, environment, sdk, tags, debug_meta,
    contexts: event.contexts?.react ? { react: event.contexts.react } : undefined,
    exception: {
      values: event.exception?.values?.map(({ type, value, stacktrace, mechanism }) => ({
        type,
        value: scrubText(value ?? ''),
        stacktrace,
        mechanism: mechanism && { type: mechanism.type, handled: mechanism.handled },
      })),
    },
    request: event.request && {
      url: event.request.url?.split(/[?#]/)[0],
      // Named here as well as in init, so the previous page address cannot go out as Referer
      headers: { 'User-Agent': event.request.headers?.['User-Agent'] },
    },
  };
}

async function loadSentry(dsn) {
  const { init, captureException, dedupeIntegration, httpContextIntegration } = await import('@sentry/browser');
  init({
    dsn,
    environment: import.meta.env.MODE,
    // The default integrations also send console output, clicks and visits, so only these 2 are used
    defaultIntegrations: false,
    integrations: [dedupeIntegration(), httpContextIntegration()],
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ['User-Agent'] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
    },
    beforeSend: keepSafeFields,
  });
  return captureException;
}

/** Make a reporter for setErrorReporter. It never rejects: a failed report must not become a new error. */
export function createSentryReporter(dsn) {
  let loading;

  return async (err, { source, componentStack } = {}) => {
    if (EXPECTED_CODES.has(err?.code)) return;
    try {
      loading ??= loadSentry(dsn);
      const captureException = await loading;
      // A rejected value that is not an Error can hold user data, so only its type is sent
      const error = err instanceof Error ? err : new Error(`Not an Error: ${typeof err}`);
      captureException(error, {
        tags: { runtime: 'browser', source, code: err?.code },
        contexts: componentStack ? { react: { componentStack } } : undefined,
      });
    } catch {
      // Offline, or the file is gone after a deploy: try again on the next error
      loading = undefined;
    }
  };
}
