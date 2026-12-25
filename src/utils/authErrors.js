const MESSAGES = {
  'invalid-credential': 'Incorrect email or password.',
  'user-not-found': 'Incorrect email or password.',
  'wrong-password': 'Incorrect email or password.',
  'email-already-in-use': 'An account with this email already exists. Try logging in instead.',
  'weak-password': 'That password is too weak. Use at least 6 characters.',
  'password-does-not-meet-requirements': 'That password is too weak. Use a longer one, with capitals, numbers and symbols.',
  'requires-recent-login': 'For your security, sign out and in again first.',
  'too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'popup-closed-by-user': 'The sign-in window was closed before it finished. Please try again.',
  'network-request-failed': 'Network error. Check your connection and try again.'
};

const DEFAULT_MESSAGE = 'Something went wrong. Please try again.';

/**
 * Maps a Firebase Auth error code (for example "auth/wrong-password") to a message for the user.
 * Wrong password and unknown email share one message, so the form does not reveal which emails exist.
 * The fallback is for codes without a message of their own.
 */
export function friendlyAuthError(code, fallback = DEFAULT_MESSAGE) {
  const key = typeof code === 'string' ? code.replace(/^auth\//, '') : '';
  return MESSAGES[key] || fallback;
}
