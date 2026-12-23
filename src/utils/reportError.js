/**
 * One place for client errors to go. Nothing is sent anywhere until a provider is plugged in with
 * setErrorReporter: choosing one is the owner's decision.
 */
let reporter = () => {};

export function setErrorReporter(send) {
  reporter = typeof send === 'function' ? send : () => {};
}

export function reportError(err, context = {}) {
  try {
    reporter(err, context);
  } catch {
    // Reporting must never cause a second error
  }
}

/** Report errors that nothing in the app caught. */
export function registerGlobalErrorHandlers(target = window) {
  target.addEventListener('error', (event) => {
    reportError(event.error || event.message, { source: 'window.onerror' });
  });
  target.addEventListener('unhandledrejection', (event) => {
    reportError(event.reason, { source: 'unhandledrejection' });
  });
}
