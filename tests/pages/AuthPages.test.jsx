import { render, screen, act, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Login from '../../src/pages/Login';
import Register from '../../src/pages/Register';
import { AuthProvider } from '../../src/context/AuthContext';
import { ThemeProvider } from '../../src/context/ThemeContext';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as auth from 'firebase/auth';
import { friendlyAuthError } from '../../src/utils/authErrors';

describe('friendlyAuthError', () => {
  it.each([
    ['auth/invalid-credential', 'Incorrect email or password.'],
    ['auth/user-not-found', 'Incorrect email or password.'],
    ['auth/wrong-password', 'Incorrect email or password.'],
    ['auth/email-already-in-use', 'An account with this email already exists. Try logging in instead.'],
    ['auth/weak-password', 'That password is too weak. Use at least 6 characters.'],
    ['auth/too-many-requests', 'Too many attempts. Please wait a moment and try again.'],
    ['auth/popup-closed-by-user', 'The sign-in window was closed before it finished. Please try again.'],
    ['auth/network-request-failed', 'Network error. Check your connection and try again.']
  ])('maps %s to a friendly message', (code, message) => {
    expect(friendlyAuthError(code)).toBe(message);
  });

  it('falls back to a generic message for unknown or missing codes', () => {
    expect(friendlyAuthError('auth/something-new')).toBe('Something went wrong. Please try again.');
    expect(friendlyAuthError(undefined)).toBe('Something went wrong. Please try again.');
  });
});

describe('Auth Pages (Login and Register)', () => {
  beforeEach(() => {
    document.body.className = '';
    vi.clearAllMocks();
  });

  describe('Login', () => {
    it('renders login form, handles input, and submits credentials', async () => {
      // Mock logged out state so it doesn't auto-redirect to /
      vi.spyOn(auth, 'onAuthStateChanged').mockImplementation((_auth, cb) => {
        cb(null);
        return vi.fn();
      });

      render(
        <MemoryRouter initialEntries={['/login']}>
          <AuthProvider>
            <ThemeProvider>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/" element={<div data-testid="dashboard">Dashboard</div>} />
              </Routes>
            </ThemeProvider>
          </AuthProvider>
        </MemoryRouter>
      );

      expect(document.body.classList.contains('auth-page')).toBe(true);
      expect(screen.getByPlaceholderText('Email')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Password')).toBeInTheDocument();

      fireEvent.change(screen.getByPlaceholderText('Email'), { target: { value: 'user@example.com' } });
      fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'secret123' } });

      await act(async () => {
        screen.getByRole('button', { name: /Login/i }).click();
      });

      expect(auth.signInWithEmailAndPassword).toHaveBeenCalledWith(
        expect.anything(),
        'user@example.com',
        'secret123'
      );
    });

    it('shows a friendly alert, not the raw Firebase message, when login fails', async () => {
      vi.spyOn(auth, 'onAuthStateChanged').mockImplementation((_auth, cb) => {
        cb(null);
        return vi.fn();
      });
      auth.signInWithEmailAndPassword.mockRejectedValueOnce(
        Object.assign(new Error('Firebase: Error (auth/invalid-credential).'), { code: 'auth/invalid-credential' })
      );

      render(
        <MemoryRouter initialEntries={['/login']}>
          <AuthProvider>
            <ThemeProvider>
              <Routes>
                <Route path="/login" element={<Login />} />
              </Routes>
            </ThemeProvider>
          </AuthProvider>
        </MemoryRouter>
      );

      fireEvent.change(screen.getByPlaceholderText('Email'), { target: { value: 'user@example.com' } });
      fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'wrong' } });
      await act(async () => {
        screen.getByRole('button', { name: /Login/i }).click();
      });

      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent('Incorrect email or password.');
      expect(alert).not.toHaveTextContent('Firebase');
    });

    it('handles Google sign in on login page', async () => {
      vi.spyOn(auth, 'onAuthStateChanged').mockImplementation((_auth, cb) => {
        cb(null);
        return vi.fn();
      });

      render(
        <MemoryRouter initialEntries={['/login']}>
          <AuthProvider>
            <ThemeProvider>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/" element={<div data-testid="dashboard">Dashboard</div>} />
              </Routes>
            </ThemeProvider>
          </AuthProvider>
        </MemoryRouter>
      );

      await act(async () => {
        screen.getByText('Continue with Google').click();
      });

      expect(auth.signInWithPopup).toHaveBeenCalled();
    });
  });

  describe('Login password reset', () => {
    function renderLogin() {
      vi.spyOn(auth, 'onAuthStateChanged').mockImplementation((_auth, cb) => {
        cb(null);
        return vi.fn();
      });
      return render(
        <MemoryRouter initialEntries={['/login']}>
          <AuthProvider>
            <ThemeProvider>
              <Routes>
                <Route path="/login" element={<Login />} />
              </Routes>
            </ThemeProvider>
          </AuthProvider>
        </MemoryRouter>
      );
    }

    function typeEmail(value) {
      fireEvent.change(screen.getByPlaceholderText('Email'), { target: { value } });
    }

    async function clickForgot() {
      await act(async () => {
        screen.getByRole('button', { name: 'Forgot your password?' }).click();
      });
    }

    it('has no placeholder link and sends a reset email with a neutral confirmation', async () => {
      const send = vi.spyOn(auth, 'sendPasswordResetEmail').mockResolvedValueOnce(undefined);
      renderLogin();
      expect(document.querySelector('a[href="#"]')).toBeNull();

      typeEmail('user@example.com');
      await clickForgot();

      expect(send).toHaveBeenCalledWith(expect.anything(), 'user@example.com');
      expect(screen.getByRole('status')).toHaveTextContent('If an account exists for that email, a password reset email was sent.');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('shows the same confirmation when no account exists for the email', async () => {
      vi.spyOn(auth, 'sendPasswordResetEmail').mockRejectedValueOnce(
        Object.assign(new Error('Firebase: Error (auth/user-not-found).'), { code: 'auth/user-not-found' })
      );
      renderLogin();

      typeEmail('nobody@example.com');
      await clickForgot();

      expect(screen.getByRole('status')).toHaveTextContent('If an account exists for that email, a password reset email was sent.');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('asks for an email first and does not call Firebase when the field is empty', async () => {
      const send = vi.spyOn(auth, 'sendPasswordResetEmail').mockResolvedValue(undefined);
      send.mockClear();
      renderLogin();

      await clickForgot();

      expect(screen.getByRole('alert')).toHaveTextContent('Enter your email address above');
      expect(send).not.toHaveBeenCalled();
    });

    it('shows a friendly alert for an invalid email and for other failures', async () => {
      const send = vi.spyOn(auth, 'sendPasswordResetEmail');
      send.mockRejectedValueOnce(Object.assign(new Error('bad'), { code: 'auth/invalid-email' }));
      renderLogin();

      typeEmail('not-an-email');
      await clickForgot();
      expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address.');

      send.mockRejectedValueOnce(Object.assign(new Error('slow down'), { code: 'auth/too-many-requests' }));
      await clickForgot();
      expect(screen.getByRole('alert')).toHaveTextContent('Too many attempts. Please wait a moment and try again.');
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
  });

  describe('Register', () => {
    it('validates matching passwords before calling signup', async () => {
      vi.spyOn(auth, 'onAuthStateChanged').mockImplementation((_auth, cb) => {
        cb(null);
        return vi.fn();
      });

      render(
        <MemoryRouter initialEntries={['/register']}>
          <AuthProvider>
            <ThemeProvider>
              <Routes>
                <Route path="/register" element={<Register />} />
              </Routes>
            </ThemeProvider>
          </AuthProvider>
        </MemoryRouter>
      );

      fireEvent.change(screen.getByPlaceholderText('Email'), { target: { value: 'newuser@example.com' } });
      fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'secret123' } });
      fireEvent.change(screen.getByPlaceholderText('Confirm Password'), { target: { value: 'different' } });

      await act(async () => {
        screen.getByRole('button', { name: /Register/i }).click();
      });

      expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
      expect(auth.createUserWithEmailAndPassword).not.toHaveBeenCalled();
    });

    it('submits signup when passwords match', async () => {
      vi.spyOn(auth, 'onAuthStateChanged').mockImplementation((_auth, cb) => {
        cb(null);
        return vi.fn();
      });

      render(
        <MemoryRouter initialEntries={['/register']}>
          <AuthProvider>
            <ThemeProvider>
              <Routes>
                <Route path="/register" element={<Register />} />
                <Route path="/" element={<div data-testid="dashboard">Dashboard</div>} />
              </Routes>
            </ThemeProvider>
          </AuthProvider>
        </MemoryRouter>
      );

      fireEvent.change(screen.getByPlaceholderText('Email'), { target: { value: 'newuser@example.com' } });
      fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'matchingPass' } });
      fireEvent.change(screen.getByPlaceholderText('Confirm Password'), { target: { value: 'matchingPass' } });
      fireEvent.click(screen.getByRole('checkbox'));

      await act(async () => {
        screen.getByRole('button', { name: /Register/i }).click();
      });

      expect(auth.createUserWithEmailAndPassword).toHaveBeenCalledWith(
        expect.anything(),
        'newuser@example.com',
        'matchingPass'
      );
    });

    it('shows a friendly alert when the email is already registered', async () => {
      vi.spyOn(auth, 'onAuthStateChanged').mockImplementation((_auth, cb) => {
        cb(null);
        return vi.fn();
      });
      auth.createUserWithEmailAndPassword.mockRejectedValueOnce(
        Object.assign(new Error('Firebase: Error (auth/email-already-in-use).'), { code: 'auth/email-already-in-use' })
      );

      render(
        <MemoryRouter initialEntries={['/register']}>
          <AuthProvider>
            <ThemeProvider>
              <Routes>
                <Route path="/register" element={<Register />} />
              </Routes>
            </ThemeProvider>
          </AuthProvider>
        </MemoryRouter>
      );

      fireEvent.change(screen.getByPlaceholderText('Email'), { target: { value: 'taken@example.com' } });
      fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'matchingPass' } });
      fireEvent.change(screen.getByPlaceholderText('Confirm Password'), { target: { value: 'matchingPass' } });
      fireEvent.click(screen.getByRole('checkbox'));
      await act(async () => {
        screen.getByRole('button', { name: /Register/i }).click();
      });

      expect(screen.getByRole('alert')).toHaveTextContent('An account with this email already exists. Try logging in instead.');
    });

    it('requires agreement to terms before submitting registration', async () => {
      vi.spyOn(auth, 'onAuthStateChanged').mockImplementation((_auth, cb) => {
        cb(null);
        return vi.fn();
      });

      render(
        <MemoryRouter initialEntries={['/register']}>
          <AuthProvider>
            <ThemeProvider>
              <Routes>
                <Route path="/register" element={<Register />} />
              </Routes>
            </ThemeProvider>
          </AuthProvider>
        </MemoryRouter>
      );

      fireEvent.change(screen.getByPlaceholderText('Email'), { target: { value: 'test@example.com' } });
      fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'matchingPass' } });
      fireEvent.change(screen.getByPlaceholderText('Confirm Password'), { target: { value: 'matchingPass' } });

      await act(async () => {
        screen.getByRole('button', { name: /Register/i }).click();
      });

      expect(screen.getByText(/You must agree to the Terms of Service/i)).toBeInTheDocument();
      expect(auth.createUserWithEmailAndPassword).not.toHaveBeenCalled();
    });
  });
});
