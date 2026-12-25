import { render, screen, fireEvent, act } from '../utils/test-utils';
import SettingsPage from '../../src/pages/Settings';
import { setErrorReporter } from '../../src/utils/reportError';
import * as firebaseAuth from 'firebase/auth';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../src/api/user', () => ({ deleteUserAccount: vi.fn(), exportUserData: vi.fn() }));

const user = (...providerIds) => ({ uid: 'u1', email: 'test@bithab.local', displayName: 'Old Name', providerData: providerIds.map(providerId => ({ providerId })) });
let reauthenticate;
let logged;
let reported;

async function open(currentUser = user('password')) {
  firebaseAuth.onAuthStateChanged.mockImplementationOnce((_auth, next) => { next(currentUser); return () => {}; });
  render(<SettingsPage />, { route: '/settings' });
  await act(async () => {});
}
const press = (name) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
const submit = () => act(async () => { fireEvent.submit(screen.getByRole('dialog').querySelector('form')); });
const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const passwordForm = (current, next, confirm) => {
  fill('Current password', current);
  fill('New password', next);
  fill('Confirm new password', confirm);
};
const values = () => ['Current password', 'New password', 'Confirm new password'].map(l => screen.getByLabelText(l).value);
const shownName = () => document.getElementById('settings-display-name').textContent;

describe('managing the account', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    reported = vi.fn();
    setErrorReporter(reported);
    reauthenticate = vi.spyOn(firebaseAuth, 'reauthenticateWithCredential').mockResolvedValue({});
    vi.spyOn(firebaseAuth.EmailAuthProvider, 'credential').mockImplementation((email, password) => ({ email, password }));
  });
  afterEach(() => {
    setErrorReporter(null);
    firebaseAuth.updatePassword.mockReset().mockResolvedValue();
    firebaseAuth.updateProfile.mockReset().mockResolvedValue();
    vi.restoreAllMocks();
  });

  it('saves a new name and shows it at once', async () => {
    await open();
    expect(shownName()).toBe('Old Name');
    await press('Change name');
    expect(screen.getByLabelText('Display name')).toHaveFocus();
    fill('Display name', '  New   Name ');
    await submit();
    expect(firebaseAuth.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1' }), { displayName: 'New Name' });
    expect(shownName()).toBe('New Name');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Name changed.');
  });

  it('refuses a blank or very long name', async () => {
    await open();
    await press('Change name');
    fill('Display name', '   ');
    await submit();
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a name.');
    fill('Display name', 'x'.repeat(51));
    await submit();
    expect(screen.getByRole('alert')).toHaveTextContent('Use at most 50 characters.');
    expect(firebaseAuth.updateProfile).not.toHaveBeenCalled();
    fill('Display name', '😀'.repeat(50));
    await submit();
    expect(firebaseAuth.updateProfile).toHaveBeenCalledTimes(1);
  });

  it('keeps the name and the text when it cannot be saved', async () => {
    await open();
    firebaseAuth.updateProfile.mockRejectedValue({ code: 'auth/network-request-failed' });
    await press('Change name');
    fill('Display name', 'New Name');
    await submit();
    expect(screen.getByRole('alert')).toHaveTextContent('Network error.');
    expect(screen.getByLabelText('Display name')).toHaveValue('New Name');
    expect(shownName()).toBe('Old Name');
  });

  it('changes the password after checking the current one', async () => {
    await open();
    await press('Change password');
    expect(screen.getByLabelText('Current password')).toHaveFocus();
    passwordForm('old-secret', 'new-secret', 'new-secret');
    await submit();
    expect(reauthenticate).toHaveBeenCalledWith(expect.anything(), { email: 'test@bithab.local', password: 'old-secret' });
    expect(firebaseAuth.updatePassword).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1' }), 'new-secret');
    expect(reauthenticate.mock.invocationCallOrder[0]).toBeLessThan(firebaseAuth.updatePassword.mock.invocationCallOrder[0]);
    expect(screen.getByRole('alert')).toHaveTextContent('Password changed.');
    await press('Change password');
    expect(values()).toEqual(['', '', '']);
  });

  it.each([
    [['', 'new-secret', 'new-secret'], 'Fill in all three fields.'],
    [['old-secret', 'new-secret', 'new-secreT'], 'The new passwords do not match.'],
    [['old-secret', 'old-secret', 'old-secret'], 'The new password is the same as the current one.']
  ])('does not send %j', async (entered, message) => {
    await open();
    await press('Change password');
    passwordForm(...entered);
    await submit();
    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(reauthenticate).not.toHaveBeenCalled();
  });

  it.each([
    ['auth/invalid-credential', 'The current password is not correct.'],
    ['auth/wrong-password', 'The current password is not correct.'],
    ['auth/too-many-requests', 'Too many attempts. Please wait a moment and try again.'],
    ['auth/weak-password', 'That password is too weak. Use at least 6 characters.'],
    ['auth/password-does-not-meet-requirements', 'That password is too weak. Use a longer one'],
    ['auth/internal-error', 'Could not change the password. Please try again.']
  ])('explains %s, clears the fields, and logs no password', async (code, message) => {
    await open();
    const error = Object.assign(new Error(`failed for old-secret and new-secret`), { code });
    if (/weak|requirements/.test(code)) firebaseAuth.updatePassword.mockRejectedValue(error);
    else reauthenticate.mockRejectedValue(error);
    await press('Change password');
    passwordForm('old-secret', 'new-secret', 'new-secret');
    await submit();
    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(values()).toEqual(['', '', '']);
    const output = [...logged.mock.calls, ...reported.mock.calls].flat().map(x => (x instanceof Error ? x.stack + x.message : JSON.stringify(x))).join();
    expect(output).not.toMatch(/old-secret|new-secret/);
  });

  it('explains to a Google-only account that there is no password', async () => {
    await open(user('google.com'));
    expect(screen.queryByRole('button', { name: 'Change password' })).not.toBeInTheDocument();
    expect(screen.getByText(/You sign in with Google, so BitHab has no password for you/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change name' })).toBeInTheDocument();
  });

  it('offers the password form when an account has both ways to sign in', async () => {
    await open(user('google.com', 'password'));
    expect(screen.getByRole('button', { name: 'Change password' })).toBeInTheDocument();
  });
});
