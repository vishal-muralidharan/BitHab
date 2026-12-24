import { render, screen, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import * as firebaseAuth from 'firebase/auth';
import { getDoc, setDoc } from 'firebase/firestore';
import App from '../../src/App';
import { CURRENT_TERMS_VERSION } from '../../src/config/legal';

const newUser = { uid: 'user-g', email: 'g@bithab.local' };
const consentWrites = () => setDoc.mock.calls.filter(([, data]) => data && 'agreed_to_terms' in data);
const consentModal = () => screen.queryByRole('dialog', { name: /Updated Terms/ });

async function signUpWithGoogle({ tick }) {
  window.history.pushState({}, '', '/register');
  render(<App />);
  await act(async () => {});
  if (tick) fireEvent.click(screen.getByRole('checkbox'));
  await act(async () => { document.getElementById('google-signin-btn').click(); });
}

// The pages load on demand: fetch the ones these tests open before they start
beforeAll(() => Promise.all([
  import('../../src/pages/Dashboard'),
  import('../../src/pages/Register')
]));

describe('signing up with Google', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Nobody is signed in, and the new account has no document yet
    let authChanged;
    vi.spyOn(firebaseAuth, 'onAuthStateChanged').mockImplementation((auth, cb) => {
      authChanged = cb;
      cb(null);
      return vi.fn();
    });
    vi.spyOn(firebaseAuth, 'signInWithPopup').mockImplementation(async () => {
      authChanged(newUser);
      return { user: newUser };
    });
    getDoc.mockReset().mockResolvedValue({ exists: () => false, data: () => undefined });
    setDoc.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it('records the consent ticked on the form and does not ask again', async () => {
    await signUpWithGoogle({ tick: true });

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

    expect(consentWrites()).toHaveLength(0);
    expect(consentModal()).toBeInTheDocument();
  });

  it('asks again when the consent could not be written', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setDoc.mockRejectedValue(new Error('denied'));

    await signUpWithGoogle({ tick: true });

    expect(consentModal()).toBeInTheDocument();
  });
});
