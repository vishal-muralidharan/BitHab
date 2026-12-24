// Sends the log lines of the functions to Sentry. Does nothing when SENTRY_DSN is not set.
// This file is outside netlify/functions, because Netlify turns every file there into an endpoint.
import * as Sentry from '@sentry/node';

const enabled = Boolean(process.env.SENTRY_DSN);

if (enabled) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.CONTEXT || 'production',
    // The default integrations collect request data and console output: only the lines below are sent
    defaultIntegrations: false,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
    },
  });
}

/** Anyone can send a bad token, so it is a log line and not an issue: it must not use up the error quota. */
const LOG_ONLY = new Set(['token-rejected']);

/** Send one log line, and raise an issue for a server failure. The user hash stays in the Netlify log. */
export function sendLog(level, event, details = {}) {
  if (!enabled) return;
  const { user: _user, ...safe } = details;
  const attributes = { runtime: 'function', ...safe };
  try {
    Sentry.logger[level](event, attributes);
    if (level === 'error' && !LOG_ONLY.has(event)) {
      Sentry.captureMessage(event, { level, tags: attributes });
    }
  } catch {
    // Reporting must never change what the function answers
  }
}

/** Wait until the lines are sent: the function is frozen as soon as it answers. */
export async function flushLogs() {
  if (!enabled) return;
  try {
    await Sentry.flush(2000);
  } catch {
    // Same as above
  }
}
