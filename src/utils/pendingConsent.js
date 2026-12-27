/**
 * The consent ticked on the sign-up form, while Google is open in place of the app. It stays in this tab only, and
 * counts for the sign-in that was started with it: signing out, a failed sign-in and 15 minutes end it.
 */
const KEY = 'bithab-pending-consent';
const MAX_AGE_MS = 15 * 60 * 1000;

export function keepPendingConsent({ agreedToTerms, termsVersion }) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ agreedToTerms, termsVersion, at: Date.now() }));
  } catch {
    // Without storage the app asks after the sign-in
  }
}

export function clearPendingConsent() {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was kept
  }
}

/** The kept consent, once; null when there is none */
export function takePendingConsent() {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(KEY));
    clearPendingConsent();
    const age = Date.now() - kept?.at;
    return age >= 0 && age <= MAX_AGE_MS ? kept : null;
  } catch {
    return null;
  }
}
