import { render, screen, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import * as authApi from '../../src/api/auth';
import { getDoc, setDoc } from '../../src/api/documents';
import App from '../../src/App';
import { CURRENT_TERMS_VERSION } from '../../src/config/legal';

const newUser = { uid: 'user-g', email: 'g@bithab.local' };
const consentWrites = () => setDoc.mock.calls.filter(([, data]) => data && 'agreed_to_terms' in data);
const consentModal = () => screen.queryByRole('dialog', { name: /Updated Terms/ });

const PENDING = 'bithab-pending-consent';
let signedIn;
let unmount;

// Google opens in place of the app, so the app starts again when the person is back, on the login page
async function comeBack(user) {
  unmount();
  signedIn = user;
  window.history.pushState({}, '', '/login');
  render(<App />);
  await act(async () => {});
}

async function signUpWithGoogle({ tick }) {
  window.history.pushState({}, '', '/register');
  ({ unmount } = render(<App />));
  await act(async () => {});
  if (tick) fireEvent.click(screen.getByRole('checkbox'));
  await act(async () => { document.getElementById('google-signin-btn').click(); });
}

// The pages load on demand: fetch the ones these tests open before they start
beforeAll(() => Promise.all([
  import('../../src/pages/Dashboard'),
  import('../../src/pages/Login'),
  import('../../src/pages/Register')
]));

describe('signing up with Google', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Nobody is signed in, and the new account has no document yet
    signedIn = null;
    window.sessionStorage.clear();
    vi.spyOn(authApi, 'onAuthStateChanged').mockImplementation((auth, cb) => {
      cb(signedIn);
      return vi.fn();
    });
    // The page is left, so the promise never resolves
    vi.spyOn(authApi, 'signInWithGoogle').mockImplementation(() => new Promise(() => {}));
    getDoc.mockReset().mockResolvedValue({ exists: () => false, data: () => undefined });
    setDoc.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it('records the consent ticked on the form and does not ask again', async () => {
    await signUpWithGoogle({ tick: true });
    expect(consentWrites()).toHaveLength(0);
    getDoc.mockResolvedValue({ exists: () => true, data: () => ({ agreed_to_terms: true, terms_version: CURRENT_TERMS_VERSION }) });
    await comeBack(newUser);

    expect(window.location.pathname).toBe('/');
    expect(consentWrites()).toHaveLength(1);
    const [ref, data, options] = consentWrites()[0];
    expect(ref.path).toBe('users/user-g');
    expect(data).toEqual({ agreed_to_terms: true, agreed_to_terms_at: 'MOCK_TIMESTAMP', terms_version: CURRENT_TERMS_VERSION });
    expect(options).toEqual({ merge: true });
    expect(consentModal()).not.toBeInTheDocument();
  });

  it('writes nothing and asks when the box was not ticked', async () => {
    await signUpWithGoogle({ tick: false });
    await comeBack(newUser);

    expect(consentWrites()).toHaveLength(0);
    expect(consentModal()).toBeInTheDocument();
  });

  it('asks again when the consent could not be written', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setDoc.mockRejectedValue(new Error('denied'));

    await signUpWithGoogle({ tick: true });
    await comeBack(newUser);

    expect(consentModal()).toBeInTheDocument();
  });

  it('forgets the consent when the person comes back without signing in, or much later', async () => {
    await signUpWithGoogle({ tick: true });
    const kept = window.sessionStorage.getItem(PENDING);
    await comeBack(null);
    expect(window.sessionStorage.getItem(PENDING)).toBeNull();

    window.sessionStorage.setItem(PENDING, JSON.stringify({ ...JSON.parse(kept), at: Date.now() - 16 * 60 * 1000 }));
    unmount = () => {};
    document.body.innerHTML = '';
    await comeBack(newUser);
    expect(consentWrites()).toHaveLength(0);
  });

  it('records the consent once, not for the next account in the tab', async () => {
    await signUpWithGoogle({ tick: true });
    await comeBack(newUser);
    expect(consentWrites()).toHaveLength(1);
    expect(window.sessionStorage.getItem(PENDING)).toBeNull();
  });
});
