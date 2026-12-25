import { render, screen, fireEvent, waitFor } from '../utils/test-utils';
import SettingsPage from '../../src/pages/Settings';
import { THEME_STORAGE_KEY } from '../../src/context/ThemeContext';
import { ALERTS_STORAGE_KEY } from '../../src/utils/reminderAlerts';
import * as userApi from '../../src/api/user';
import * as firebaseAuth from 'firebase/auth';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../src/api/user', () => ({
  deleteUserAccount: vi.fn(() => Promise.resolve({ success: true })),
  exportUserData: vi.fn(() => Promise.resolve({ user_id: 'test-user-123' }))
}));

describe('Settings Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders account info with email, user id, and sign-in method', () => {
    render(<SettingsPage />, { route: '/settings' });

    expect(screen.getByRole('heading', { level: 1, name: /Settings/i })).toBeInTheDocument();
    expect(document.getElementById('settings-email')).toHaveTextContent('test@bithab.local');
    expect(document.getElementById('settings-uid')).toHaveTextContent('test-user-123');
    expect(screen.getByRole('button', { name: /Sign Out/i })).toBeInTheDocument();
  });

  it('opens confirmation modal and initiates sign-out when confirmed', async () => {
    render(<SettingsPage />, { route: '/settings' });

    const signOutBtn = screen.getByRole('button', { name: /Sign Out/i });
    fireEvent.click(signOutBtn);

    // Modal dialog is displayed
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText("You'll need to sign in again to continue.")).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: 'Sign out' });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('danger zone delete button opens modal and requires typing DELETE to confirm', async () => {
    render(<SettingsPage />, { route: '/settings' });

    const openDeleteBtn = screen.getByRole('button', { name: /Delete Account/i });
    fireEvent.click(openDeleteBtn);

    expect(screen.getByText('Permanently Delete Account?')).toBeInTheDocument();

    const deleteConfirmBtn = screen.getByRole('button', { name: 'Delete My Account' });
    expect(deleteConfirmBtn).toBeDisabled();

    const input = screen.getByPlaceholderText('Type DELETE to confirm');
    fireEvent.change(input, { target: { value: 'delete' } });
    expect(deleteConfirmBtn).toBeDisabled();

    fireEvent.change(input, { target: { value: 'DELETE' } });
    expect(deleteConfirmBtn).not.toBeDisabled();
  });

  it('calls deleteUserAccount and displays deleting state upon confirmation', async () => {
    render(<SettingsPage />, { route: '/settings' });

    fireEvent.click(screen.getByRole('button', { name: /Delete Account/i }));

    const input = screen.getByPlaceholderText('Type DELETE to confirm');
    fireEvent.change(input, { target: { value: 'DELETE' } });

    const deleteConfirmBtn = screen.getByRole('button', { name: 'Delete My Account' });
    fireEvent.click(deleteConfirmBtn);

    expect(userApi.deleteUserAccount).toHaveBeenCalled();
  });

  describe('local theme cache on account deletion', () => {
    function confirmDeletion() {
      render(<SettingsPage />, { route: '/settings' });
      fireEvent.click(screen.getByRole('button', { name: /Delete Account/i }));
      fireEvent.change(screen.getByPlaceholderText('Type DELETE to confirm'), { target: { value: 'DELETE' } });
      fireEvent.click(screen.getByRole('button', { name: 'Delete My Account' }));
    }

    it('removes the theme cache key and the alert records after a successful delete', async () => {
      window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ theme: 'oceanic-depths', isDarkMode: true }));

      window.localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify({ uid: 'u1', seen: {} }));

      confirmDeletion();

      await waitFor(() => expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull());
      expect(window.localStorage.getItem(ALERTS_STORAGE_KEY)).toBeNull();
    });

    it('keeps the theme cache key when the delete fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ theme: 'oceanic-depths', isDarkMode: true }));
      userApi.deleteUserAccount.mockRejectedValueOnce(new Error('server down'));

      confirmDeletion();

      await waitFor(() => expect(userApi.deleteUserAccount).toHaveBeenCalled());
      await waitFor(() => expect(screen.getByRole('button', { name: 'Delete My Account' })).not.toBeDisabled());
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).not.toBeNull();
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    });
  });

  describe('recent sign-in required to delete the account', () => {
    const reauthRequired = () => Object.assign(new Error('Please sign in again to delete your account.'), { code: 'reauth-required' });

    function confirmDeletion() {
      render(<SettingsPage />, { route: '/settings' });
      fireEvent.click(screen.getByRole('button', { name: /Delete Account/i }));
      fireEvent.change(screen.getByPlaceholderText('Type DELETE to confirm'), { target: { value: 'DELETE' } });
      fireEvent.click(screen.getByRole('button', { name: 'Delete My Account' }));
    }

    it('asks an email user for the password, re-authenticates and retries once', async () => {
      userApi.deleteUserAccount.mockRejectedValueOnce(reauthRequired());
      const reauth = vi.spyOn(firebaseAuth, 'reauthenticateWithCredential').mockResolvedValue({});

      confirmDeletion();

      const passwordInput = await screen.findByLabelText('Password');
      expect(reauth).not.toHaveBeenCalled();
      fireEvent.change(passwordInput, { target: { value: 'correct horse' } });
      fireEvent.click(screen.getByRole('button', { name: 'Delete My Account' }));

      await waitFor(() => expect(userApi.deleteUserAccount).toHaveBeenCalledTimes(2));
      expect(reauth).toHaveBeenCalledTimes(1);
    });

    it('re-authenticates a Google user with a popup and retries once', async () => {
      vi.spyOn(firebaseAuth, 'onAuthStateChanged').mockImplementationOnce((_auth, cb) => {
        cb({ uid: 'test-user-123', email: 'g@test.local', providerData: [{ providerId: 'google.com' }] });
        return vi.fn();
      });
      userApi.deleteUserAccount.mockRejectedValueOnce(reauthRequired());
      const popup = vi.spyOn(firebaseAuth, 'reauthenticateWithPopup').mockResolvedValue({});

      confirmDeletion();

      await waitFor(() => expect(userApi.deleteUserAccount).toHaveBeenCalledTimes(2));
      expect(popup).toHaveBeenCalledTimes(1);
    });

    it('shows an error and does not delete when the password is wrong', async () => {
      userApi.deleteUserAccount.mockRejectedValueOnce(reauthRequired());
      vi.spyOn(firebaseAuth, 'reauthenticateWithCredential').mockRejectedValue(
        Object.assign(new Error('wrong'), { code: 'auth/wrong-password' })
      );
      vi.spyOn(console, 'error').mockImplementation(() => {});

      confirmDeletion();

      fireEvent.change(await screen.findByLabelText('Password'), { target: { value: 'nope' } });
      fireEvent.click(screen.getByRole('button', { name: 'Delete My Account' }));

      expect(await screen.findByText('That password is not correct.')).toBeInTheDocument();
      expect(userApi.deleteUserAccount).toHaveBeenCalledTimes(1);
    });
  });
});
