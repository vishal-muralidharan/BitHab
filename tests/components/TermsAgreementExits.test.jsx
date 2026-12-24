import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Link } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import TermsAgreementModal from '../../src/components/layout/TermsAgreementModal';
import SettingsPage from '../../src/pages/Settings';
import DPDPPage from '../../src/pages/DPDP';
import * as authModule from '../../src/context/AuthContext';

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: vi.fn(),
  AuthProvider: ({ children }) => children
}));

const user = { uid: 'not-accepting', email: 'someone@bithab.local', providerData: [], metadata: {} };
let auth;

function setAuth(changes = {}) {
  auth = { currentUser: user, agreedToTerms: false, termsVersion: null, acceptTerms: vi.fn(), logout: vi.fn(() => Promise.resolve()), ...changes };
  vi.mocked(authModule.useAuth).mockReturnValue(auth);
}

function App() {
  return (
    <MemoryRouter initialEntries={['/']}>
      <TermsAgreementModal />
      <Link to="/">go home</Link>
      <Link to="/notes">go to notes</Link>
      <Routes>
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/dpdp" element={<DPDPPage />} />
        <Route path="/login" element={<p>sign-in page</p>} />
        <Route path="*" element={<p>app page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

const follow = (name) => fireEvent.click(screen.getByRole('link', { name }));
const dialog = () => screen.queryByRole('dialog', { name: /Updated Terms/i });

describe('a way out of the consent dialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAuth();
  });

  it('reaches the data export without accepting', () => {
    render(<App />);
    follow('Export my data');

    expect(dialog()).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download my data/i })).toBeEnabled();
    expect(auth.acceptTerms).not.toHaveBeenCalled();
  });

  it('reaches account deletion without accepting', () => {
    render(<App />);
    follow('Delete my account');

    expect(dialog()).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /delete account/i }));
    expect(screen.getByRole('button', { name: 'Delete My Account' })).toBeInTheDocument();
    expect(auth.acceptTerms).not.toHaveBeenCalled();
  });

  it.each(['go home', 'go to notes'])('asks again on the rest of the app (%s)', (name) => {
    render(<App />);
    follow('Delete my account');
    follow(name);

    expect(dialog()).toBeInTheDocument();
  });

  it('signs out', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByText('sign-in page')).toBeInTheDocument();
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });

  it('says so when signing out fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setAuth({ logout: vi.fn(() => Promise.reject(new Error('offline'))) });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByText('Failed to sign out. Please try again.')).toBeInTheDocument();
    expect(dialog()).toBeInTheDocument();
  });

  it('keeps the exits usable while an accept is still saving', async () => {
    setAuth({ acceptTerms: vi.fn(() => new Promise(() => {})) });
    render(<App />);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => expect(auth.logout).toHaveBeenCalledTimes(1));
  });

  it('starts over when the same account signs out and in again', () => {
    setAuth({ acceptTerms: vi.fn(() => new Promise(() => {})) });
    const { rerender } = render(<App />);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    setAuth({ currentUser: null });
    rerender(<App />);
    setAuth();
    rerender(<App />);

    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });
});
