import { render, screen, act } from '@testing-library/react';
import { AuthProvider, useAuth } from '../../src/context/AuthContext';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as auth from '../../src/api/auth';
import * as firestore from '../../src/api/documents';

function AuthConsumer() {
  const { currentUser, agreedToTerms, login, signup, logout, signInWithGoogle } = useAuth();

  return (
    <div>
      <div data-testid="user-email">{currentUser ? currentUser.email : 'logged-out'}</div>
      <div data-testid="consent">{String(agreedToTerms)}</div>
      <button onClick={() => login('user@test.com', 'password123')}>Login</button>
      <button onClick={() => signup('new@test.com', 'password123')}>Signup</button>
      <button onClick={() => logout()}>Logout</button>
      <button onClick={() => signInWithGoogle()}>Google</button>
    </div>
  );
}

describe('AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('provides current authenticated user and delegates login, signup, logout, and google sign-in', async () => {
    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    // Initial user provided by onAuthStateChanged mock in setup.js
    expect(screen.getByTestId('user-email')).toHaveTextContent('test@bithab.local');

    // Login
    await act(async () => {
      screen.getByText('Login').click();
    });
    expect(auth.signInWithEmailAndPassword).toHaveBeenCalledWith(
      expect.anything(),
      'user@test.com',
      'password123'
    );

    // Signup
    await act(async () => {
      screen.getByText('Signup').click();
    });
    expect(auth.createUserWithEmailAndPassword).toHaveBeenCalledWith(
      expect.anything(),
      'new@test.com',
      'password123'
    );

    // Logout
    await act(async () => {
      screen.getByText('Logout').click();
    });
    expect(auth.signOut).toHaveBeenCalledWith(expect.anything());

    // Google Sign-In
    await act(async () => {
      screen.getByText('Google').click();
    });
    expect(auth.signInWithGoogle).toHaveBeenCalled();
  });

  it('renders logged-out state when onAuthStateChanged yields null', async () => {
    vi.spyOn(auth, 'onAuthStateChanged').mockImplementationOnce((_auth, cb) => {
      cb(null);
      return vi.fn();
    });

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    expect(screen.getByTestId('user-email')).toHaveTextContent('logged-out');
  });

  it("reads consent from the user's profile document", async () => {
    await act(async () => {
      render(
        <AuthProvider>
          <AuthConsumer />
        </AuthProvider>
      );
    });

    // The default getDoc mock in tests/setup.js returns agreed_to_terms: true
    expect(screen.getByTestId('consent')).toHaveTextContent('true');
  });

  it('does not grant consent to the test address when the profile has none', async () => {
    // Regression for the removed test@bithab.local bypass: consent comes only from the user document.
    vi.spyOn(firestore, 'getDoc').mockResolvedValueOnce({ exists: () => true, data: () => ({}) });

    await act(async () => {
      render(
        <AuthProvider>
          <AuthConsumer />
        </AuthProvider>
      );
    });

    expect(screen.getByTestId('user-email')).toHaveTextContent('test@bithab.local');
    expect(screen.getByTestId('consent')).toHaveTextContent('false');
  });

  it('does not grant consent when the profile document does not exist', async () => {
    vi.spyOn(firestore, 'getDoc').mockResolvedValueOnce({ exists: () => false, data: () => undefined });

    await act(async () => {
      render(
        <AuthProvider>
          <AuthConsumer />
        </AuthProvider>
      );
    });

    expect(screen.getByTestId('consent')).toHaveTextContent('false');
  });

  it('shows a loading message until it is known who is signed in, and only then the children', async () => {
    let report;
    vi.mocked(auth.onAuthStateChanged).mockImplementationOnce((_, callback) => {
      report = callback;
      return () => {};
    });

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    expect(screen.getByRole('status')).toHaveTextContent('Loading...');
    expect(screen.queryByTestId('user-email')).not.toBeInTheDocument();

    await act(async () => { report(null); });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByTestId('user-email')).toHaveTextContent('logged-out');
  });
});
