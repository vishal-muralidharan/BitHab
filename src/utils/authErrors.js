const MESSAGES = {
  'invalid-credential': 'Incorrect email or password.',
  'user-not-found': 'Incorrect email or password.',
  'wrong-password': 'Incorrect email or password.',
  'email-already-in-use': 'An account with this email already exists. Try logging in instead.',
  'weak-password': 'That password is too weak. Use at least 6 characters.',
  'password-does-not-meet-requirements': 'That password is too weak. Use a longer one, with capitals, numbers and symbols.',
  'requires-recent-login': 'For your security, sign out and in again first.',
  'too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'popup-closed-by-user': 'The Google sign-in was not finished. Please try again.',
  'email-not-confirmed': 'Confirm your email address first, with the link in the email we sent you.',
  'same-password': 'The new password is the same as the current one.',
  'user-disabled': 'This account is blocked.',
  'network-request-failed': 'Network error. Check your connection and try again.'
};

const DEFAULT_MESSAGE = 'Something went wrong. Please try again.';

/**
 * Maps an error code of src/api/auth.js (for example "auth/invalid-credential") to a message for the user.
 * Wrong password and unknown email share one message, so the form does not reveal which emails exist.
 * The fallback is for codes without a message of their own.
 */
export function friendlyAuthError(code, fallback = DEFAULT_MESSAGE) {
  const key = typeof code === 'string' ? code.replace(/^auth\//, '') : '';
  return MESSAGES[key] || fallback;
}
