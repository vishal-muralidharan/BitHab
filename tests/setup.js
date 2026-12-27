import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Mock DOM globals
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// jsdom has no scrolling
window.scrollTo = vi.fn();

const localStorageMock = (function () {
  let store = {};
  return {
    getItem(key) {
      return store[key] || null;
    },
    setItem(key, value) {
      store[key] = value.toString();
    },
    removeItem(key) {
      delete store[key];
    },
    clear() {
      store = {};
    }
  };
})();
Object.defineProperty(window, 'localStorage', { value: localStorageMock });

// Mock Fullscreen API
if (!document.documentElement.requestFullscreen) {
  document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
}
if (!document.exitFullscreen) {
  document.exitFullscreen = vi.fn().mockResolvedValue(undefined);
}

// The data layer and sign-in are mocked for every suite. tests/db runs the real data layer: it passes its own client
vi.mock('../src/api/auth', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    onAuthStateChanged: vi.fn((auth, cb) => {
      // Provide mock user by default
      cb({ uid: 'test-user-123', email: 'test@bithab.local' });
      return vi.fn(); // unsubscribe mock
    }),
    signInWithEmailAndPassword: vi.fn(() => Promise.resolve({ user: { uid: 'test-user-123' } })),
    createUserWithEmailAndPassword: vi.fn(() => Promise.resolve({ user: { uid: 'test-user-123' } })),
    signOut: vi.fn(() => Promise.resolve()),
    updateProfile: vi.fn(() => Promise.resolve()),
    updatePassword: vi.fn(() => Promise.resolve()),
    reauthenticateWithPassword: vi.fn(() => Promise.resolve()),
    signInWithGoogle: vi.fn(() => Promise.resolve()),
  };
});

vi.mock('../src/api/documents', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    doc: vi.fn((db, coll, id) => ({ id, path: `${coll}/${id}` })),
    // The mock user has accepted the terms, so suites are not blocked by the consent modal.
    // Suites that test consent override getDoc themselves.
    getDoc: vi.fn(() => Promise.resolve({ exists: () => false, data: () => ({ agreed_to_terms: true }) })),
    onSnapshot: vi.fn((ref, callback) => {
      callback({ exists: () => true, data: () => ({}) });
      return vi.fn();
    }),
    setDoc: vi.fn(() => Promise.resolve()),
    runTransaction: vi.fn(() => Promise.resolve()),
    deleteDoc: vi.fn(() => Promise.resolve()),
    addDoc: vi.fn(() => Promise.resolve({ id: 'mock-doc-id' })),
    collection: vi.fn((_db, ...pathSegments) => ({ path: pathSegments.join('/') })),
    query: vi.fn((coll) => coll),
    where: vi.fn(),
    getDocs: vi.fn(() => Promise.resolve({ docs: [], empty: true, forEach: vi.fn() })),
    serverTimestamp: vi.fn(() => 'MOCK_TIMESTAMP'),
  };
});

vi.mock('../src/config/supabase', () => ({
  db: {},
  auth: { currentUser: { uid: 'test-user-123', email: 'test@bithab.local' } },
}));
