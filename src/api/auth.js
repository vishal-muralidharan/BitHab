/**
 * Sign-in with Supabase Auth, with the few functions of the Firebase Auth SDK that the app was written for.
 *
 * A user is { uid, email, displayName, photoURL, providerData, metadata, previousUid }. Errors have a `code` such as
 * 'auth/invalid-credential', which src/utils/authErrors.js turns into a text.
 */

const CODES = {
  invalid_credentials: 'invalid-credential',
  user_already_exists: 'email-already-in-use',
  email_exists: 'email-already-in-use',
  email_address_invalid: 'invalid-email',
  validation_failed: 'invalid-email',
  email_not_confirmed: 'email-not-confirmed',
  weak_password: 'weak-password',
  same_password: 'same-password',
  over_request_rate_limit: 'too-many-requests',
  over_email_send_rate_limit: 'too-many-requests',
  reauthentication_needed: 'requires-recent-login',
  user_banned: 'user-disabled',
  signup_disabled: 'operation-not-allowed'
};

function authError(code, message = code) {
  return Object.assign(new Error(message), { name: 'AuthError', code: `auth/${code}` });
}

// supabase-js resolves with an error instead of rejecting
async function ask(request) {
  const { data, error } = await request;
  if (!error) return data;
  if (error.name === 'AuthRetryableFetchError') throw authError('network-request-failed', error.message);
  throw authError(CODES[error.code] || (error.status === 429 ? 'too-many-requests' : 'internal-error'), error.message);
}

// Users ----------------------------------------------------------------------------------------------------------

/**
 * The ways to sign in, the password first. An imported Google account has an email entry in Supabase but no password
 * (`imported_without_password`), until its owner sets one with a reset email (`has_password`).
 */
function providersOf({ app_metadata: app = {}, user_metadata: own = {} }) {
  const providers = app.providers || [];
  const hasPassword = providers.includes('email') && (!app.imported_without_password || own.has_password === true);
  const hasGoogle = providers.includes('google') || app.imported_without_password === true;
  return [hasPassword && 'password', hasGoogle && 'google.com'].filter(Boolean).map(providerId => ({ providerId }));
}

function toUser(user) {
  const { app_metadata: app = {}, user_metadata: own = {} } = user;
  return {
    uid: user.id,
    email: user.email,
    // Google writes its own name at every sign-in, so the name chosen in the app has its own field
    displayName: own.display_name || own.full_name || own.name || null,
    photoURL: own.avatar_url || own.picture || null,
    providerData: providersOf(user),
    // An imported account is older than its row in Supabase
    metadata: { creationTime: app.firebase_created_at || user.created_at },
    // The id in Firebase, which older export files name
    previousUid: app.firebase_uid || null
  };
}

/**
 * Follows the session of a client. `auth.currentUser` is undefined until it is known who is signed in.
 *
 * Supabase also reports renewed tokens and a tab that comes back to the front. Listeners hear only when somebody else,
 * or nobody, is signed in: the app builds everything again then.
 */
export function createAuth(client, { redirectError = null } = {}) {
  const auth = { client, redirectError, currentUser: undefined, listeners: new Set(), isRecovery: false, onRecovery: null };

  client.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      auth.isRecovery = true;
      auth.onRecovery?.();
    }
    if (event === 'SIGNED_OUT') auth.isRecovery = false;
    const next = session?.user ? toUser(session.user) : null;
    if (auth.currentUser !== undefined && (auth.currentUser?.uid ?? null) === (next?.uid ?? null)) {
      // The same object, because the app holds it
      if (next) Object.assign(auth.currentUser, next);
      return;
    }
    auth.currentUser = next;
    [...auth.listeners].forEach(listener => listener(next));
  });

  return auth;
}

export function onAuthStateChanged(auth, listener) {
  auth.listeners.add(listener);
  if (auth.currentUser !== undefined) {
    queueMicrotask(() => { if (auth.listeners.has(listener)) listener(auth.currentUser); });
  }
  return () => auth.listeners.delete(listener);
}

// Password accounts ----------------------------------------------------------------------------------------------

export async function signInWithEmailAndPassword(auth, email, password) {
  const { user } = await ask(auth.client.auth.signInWithPassword({ email, password }));
  return { user: toUser(user) };
}

export async function createUserWithEmailAndPassword(auth, email, password) {
  const { user, session } = await ask(auth.client.auth.signUp({ email, password }));
  // Only when the project asks for a confirmed email first
  if (!session) throw authError('email-not-confirmed');
  return { user: toUser(user) };
}

/** Says nothing about whether the email has an account. The link in the email opens /reset-password. */
export async function sendPasswordResetEmail(auth, email) {
  await ask(auth.client.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` }));
}

/** Calls `listener` when the person came with the link of a reset email, and so may set a password without the old one */
export function onPasswordRecovery(auth, listener) {
  if (auth.isRecovery) listener();
  auth.onRecovery = listener;
  return () => { auth.onRecovery = null; };
}

export async function updatePassword(auth, password) {
  await ask(auth.client.auth.updateUser({ password, data: { has_password: true } }));
  auth.isRecovery = false;
}

/** Signs in again, which also counts as the recent sign-in that deleting an account needs */
export async function reauthenticateWithPassword(auth, password) {
  await signInWithEmailAndPassword(auth, auth.currentUser.email, password);
}

// Google ---------------------------------------------------------------------------------------------------------

/**
 * Leaves the page for Google, which comes back to `returnTo` signed in. So the promise does not resolve. It rejects
 * when Google cannot be opened, and when the person comes back with the browser's Back button.
 */
export async function signInWithGoogle(auth, { returnTo = '/', email } = {}) {
  await ask(auth.client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}${returnTo}`,
      queryParams: email ? { login_hint: email } : { prompt: 'select_account' }
    }
  }));
  return new Promise((_, reject) => {
    window.addEventListener('pageshow', ({ persisted }) => {
      if (persisted) reject(authError('popup-closed-by-user'));
    }, { once: true });
  });
}

/** Why Google or a link in an email did not sign the person in, from the address they came back to; null when it did */
export function takeRedirectError() {
  const { hash, search, pathname } = window.location;
  if (!['/login', '/settings', '/reset-password'].includes(pathname)) return null;
  const params = new URLSearchParams(hash.includes('error=') ? hash.slice(1) : search);
  if (!params.has('error')) return null;
  window.history.replaceState(window.history.state, '', pathname);
  return params.get('error') === 'access_denied' && !params.get('error_code')
    ? authError('popup-closed-by-user')
    : authError('redirect-failed', params.get('error_code') || params.get('error'));
}

// Everybody ------------------------------------------------------------------------------------------------------

export async function updateProfile(auth, { displayName }) {
  await ask(auth.client.auth.updateUser({ data: { display_name: displayName } }));
}

/**
 * Signs out on this device only, as before. The session is forgotten here first, so an error afterwards (no connection,
 * or an account that was just deleted) does not matter.
 */
export async function signOut(auth) {
  const { error } = await auth.client.auth.signOut({ scope: 'local' });
  if (error && auth.currentUser) throw authError('internal-error', error.message);
}
