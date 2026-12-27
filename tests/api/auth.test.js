import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAuth, createUserWithEmailAndPassword, onAuthStateChanged, onPasswordRecovery, reauthenticateWithPassword, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithGoogle, signOut, takeRedirectError, updatePassword, updateProfile
} from '../../src/api/auth';

vi.unmock('../../src/api/auth');

const person = (id = 'u1', more = {}) => ({ id, email: `${id}@example.test`, created_at: '2026-12-01T00:00:00Z', app_metadata: { providers: ['email'] }, user_metadata: {}, ...more });
const ok = (data = {}) => vi.fn(async () => ({ data, error: null }));
const fails = (error) => vi.fn(async () => ({ data: { user: null, session: null }, error }));

let report;
let client;
let auth;
beforeEach(() => {
  client = { auth: { onAuthStateChange: vi.fn((listener) => { report = listener; }) } };
  auth = createAuth(client);
  window.history.replaceState(null, '', '/');
});
afterEach(() => vi.restoreAllMocks());

describe('who is signed in', () => {
  it('tells listeners only when somebody else, or nobody, is signed in', () => {
    const seen = vi.fn();
    onAuthStateChanged(auth, seen);
    expect(auth.currentUser).toBeUndefined();
    report('INITIAL_SESSION', { user: person() });
    const first = auth.currentUser;
    // A tab that comes to the front, a renewed token and a second sign-in of the same person
    for (const event of ['SIGNED_IN', 'TOKEN_REFRESHED', 'SIGNED_IN']) report(event, { user: person() });
    expect(seen).toHaveBeenCalledTimes(1);
    expect(auth.currentUser).toBe(first);
    report('SIGNED_IN', { user: person('u2') });
    report('SIGNED_OUT', null);
    report('SIGNED_OUT', null);
    expect(seen.mock.calls.map(([user]) => user?.uid ?? null)).toEqual(['u1', 'u2', null]);
  });

  it('tells a late listener, and nobody after it stopped', async () => {
    report('INITIAL_SESSION', null);
    const late = vi.fn();
    const stop = onAuthStateChanged(auth, late);
    await Promise.resolve();
    expect(late).toHaveBeenCalledWith(null);
    stop();
    report('SIGNED_IN', { user: person() });
    expect(late).toHaveBeenCalledTimes(1);
  });

  it('keeps the chosen name when Google writes its own', () => {
    report('SIGNED_IN', { user: person('u1', { user_metadata: { full_name: 'Google Name', avatar_url: 'https://x.test/a.png' } }) });
    expect(auth.currentUser).toMatchObject({ displayName: 'Google Name', photoURL: 'https://x.test/a.png' });
    report('USER_UPDATED', { user: person('u1', { user_metadata: { full_name: 'Google Name', display_name: 'My Name' } }) });
    expect(auth.currentUser.displayName).toBe('My Name');
  });

  it.each([
    ['a password account', { providers: ['email'] }, {}, ['password']],
    ['a Google account', { providers: ['google'] }, {}, ['google.com']],
    ['both', { providers: ['email', 'google'] }, {}, ['password', 'google.com']],
    ['an imported Google account', { providers: ['email'], imported_without_password: true }, {}, ['google.com']],
    ['the same after a Google sign-in', { providers: ['email', 'google'], imported_without_password: true }, {}, ['google.com']],
    ['the same after a password was set', { providers: ['email', 'google'], imported_without_password: true }, { has_password: true }, ['password', 'google.com']]
  ])('knows how %s signs in', (_name, app_metadata, user_metadata, expected) => {
    report('SIGNED_IN', { user: person('u1', { app_metadata, user_metadata }) });
    expect(auth.currentUser.providerData.map(p => p.providerId)).toEqual(expected);
  });

  it('knows the id and the age an imported account had in Firebase', () => {
    report('SIGNED_IN', { user: person('u1', { app_metadata: { firebase_uid: 'old', firebase_created_at: '2025-01-01T00:00:00Z' } }) });
    expect(auth.currentUser).toMatchObject({ previousUid: 'old', metadata: { creationTime: '2025-01-01T00:00:00Z' } });
  });
});

describe('signing in with a password', () => {
  it('gives the user', async () => {
    client.auth.signInWithPassword = ok({ user: person() });
    client.auth.signUp = ok({ user: person('new'), session: {} });
    expect((await signInWithEmailAndPassword(auth, 'a@b.test', 'pw')).user.uid).toBe('u1');
    expect((await createUserWithEmailAndPassword(auth, 'a@b.test', 'pw')).user.uid).toBe('new');
  });

  it.each([
    [{ code: 'invalid_credentials' }, 'auth/invalid-credential'],
    [{ code: 'over_request_rate_limit', status: 429 }, 'auth/too-many-requests'],
    [{ status: 429 }, 'auth/too-many-requests'],
    [{ name: 'AuthRetryableFetchError', status: 0 }, 'auth/network-request-failed'],
    [{ code: 'something_new' }, 'auth/internal-error']
  ])('rejects %o with %s', async (error, code) => {
    client.auth.signInWithPassword = fails(error);
    await expect(signInWithEmailAndPassword(auth, 'a@b.test', 'pw')).rejects.toMatchObject({ code });
  });

  it('says so when the email has to be confirmed first', async () => {
    client.auth.signUp = ok({ user: person(), session: null });
    await expect(createUserWithEmailAndPassword(auth, 'a@b.test', 'pw')).rejects.toMatchObject({ code: 'auth/email-not-confirmed' });
  });

  it('checks the current password with a new sign-in', async () => {
    client.auth.signInWithPassword = ok({ user: person() });
    report('SIGNED_IN', { user: person() });
    await reauthenticateWithPassword(auth, 'pw');
    expect(client.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'u1@example.test', password: 'pw' });
  });
});

describe('a forgotten password', () => {
  it('sends a link that opens the page for a new one', async () => {
    client.auth.resetPasswordForEmail = ok();
    await sendPasswordResetEmail(auth, 'a@b.test');
    expect(client.auth.resetPasswordForEmail).toHaveBeenCalledWith('a@b.test', { redirectTo: `${window.location.origin}/reset-password` });
  });

  it('allows a new password only to who came with the link, whether the page or the sign-in is first', async () => {
    const allowed = vi.fn();
    const stop = onPasswordRecovery(auth, allowed);
    report('INITIAL_SESSION', { user: person() });
    expect(allowed).not.toHaveBeenCalled();
    report('PASSWORD_RECOVERY', { user: person() });
    expect(allowed).toHaveBeenCalledTimes(1);
    stop();
    onPasswordRecovery(auth, allowed)();
    expect(allowed).toHaveBeenCalledTimes(2);

    client.auth.updateUser = ok();
    await updatePassword(auth, 'new-pw');
    expect(client.auth.updateUser).toHaveBeenCalledWith({ password: 'new-pw', data: { has_password: true } });
    onPasswordRecovery(auth, allowed)();
    expect(allowed).toHaveBeenCalledTimes(2);
  });
});

describe('signing in with Google', () => {
  it('comes back to the asked page, and fails when the person uses Back', async () => {
    client.auth.signInWithOAuth = ok();
    const result = signInWithGoogle(auth, { returnTo: '/settings', email: 'me@example.test' });
    await new Promise(resolve => { setTimeout(resolve); });
    expect(client.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/settings`, queryParams: { login_hint: 'me@example.test' } }
    });
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    await expect(result).rejects.toMatchObject({ code: 'auth/popup-closed-by-user' });
  });

  it.each([
    ['/login#error=access_denied&error_description=x', 'auth/popup-closed-by-user'],
    ['/login?error=server_error&error_code=unexpected_failure', 'auth/redirect-failed'],
    ['/reset-password#error=access_denied&error_code=otp_expired', 'auth/redirect-failed']
  ])('reads what went wrong from %s, once', (address, code) => {
    window.history.replaceState(null, '', address);
    expect(takeRedirectError()).toMatchObject({ code });
    expect(window.location.href).toBe(`${window.location.origin}${address.split(/[?#]/)[0]}`);
    expect(takeRedirectError()).toBeNull();
  });

  it('leaves every other address alone', () => {
    for (const address of ['/login#access_token=a&type=signup', '/notes?error=1']) {
      window.history.replaceState(null, '', address);
      expect(takeRedirectError()).toBeNull();
      expect(window.location.href).toBe(`${window.location.origin}${address}`);
    }
  });
});

describe('the account', () => {
  it('stores the name in its own field', async () => {
    client.auth.updateUser = ok();
    await updateProfile(auth, { displayName: 'New' });
    expect(client.auth.updateUser).toHaveBeenCalledWith({ data: { display_name: 'New' } });
  });

  it('signs out on this device, also when the account is gone already', async () => {
    report('SIGNED_IN', { user: person() });
    client.auth.signOut = vi.fn(async () => { report('SIGNED_OUT', null); return { error: { message: 'no such user' } }; });
    await signOut(auth);
    expect(client.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    report('SIGNED_IN', { user: person() });
    client.auth.signOut = vi.fn(async () => ({ error: { message: 'x' } }));
    await expect(signOut(auth)).rejects.toMatchObject({ code: 'auth/internal-error' });
  });
});
