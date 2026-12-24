import { useEffect } from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import * as firebaseAuth from 'firebase/auth';
import { getDoc, setDoc, addDoc, onSnapshot } from 'firebase/firestore';
import App from '../../src/App';
import { AuthProvider, useAuth } from '../../src/context/AuthContext';
import { ActivityProvider, useActivities } from '../../src/context/ActivityContext';
import { GoalProvider, useGoals } from '../../src/context/GoalContext';
import { NoteProvider, useNotes } from '../../src/context/NoteContext';
import { ReminderProvider, useReminders } from '../../src/context/ReminderContext';
import { ScheduleProvider, useSchedule } from '../../src/context/ScheduleContext';
import { ListProvider, useLists } from '../../src/context/ListContext';
import { FocusProvider, useFocus } from '../../src/context/FocusContext';

const userA = { uid: 'user-a', email: 'a@bithab.local' };
const userB = { uid: 'user-b', email: 'b@bithab.local' };

const DATA_OF_A = {
  activities: [{ id: 'a1', name: 'A-secret activity', subActivities: [] }],
  focusLogs: [{ id: 'f1', activityId: 'A-secret', duration: 25 }],
  goals: [{ id: 'g1', name: 'A-secret goal' }],
  notes: [{ id: 'n1', type: 'general', title: 'A-secret note', content: 'A-secret' }],
  reminders: [{ id: 'r1', text: 'A-secret reminder', date: '2026-11-01', time: '10:00' }],
  schedules: { '2026-11-01': ['A-secret'] },
  lists: [{ id: 'l1', title: 'A-secret list', items: [] }],
  focusData: { subjects: ['A-secret subject'], tasks: [], completedTasks: {} }
};

// Account B has accepted the terms and has no data yet
const storedFor = (ref) => ({
  exists: () => true,
  data: () => ({ agreed_to_terms: true, ...(ref.id === 'user-a' ? DATA_OF_A : {}) })
});

let authChanged;
const signIn = (user) => act(async () => { authChanged(user); });

// Every write addressed to a document of this account, as text
const writesTo = (uid) => JSON.stringify([
  ...setDoc.mock.calls.filter(([ref]) => ref.id === uid),
  ...addDoc.mock.calls.filter(([ref]) => ref.path.startsWith(`users/${uid}/`))
]);

let auth;
function AuthProbe() {
  const value = useAuth();
  useEffect(() => { auth = value; });
  return null;
}

let store;
let mounts;
function Probe() {
  const value = {
    activity: useActivities(), goal: useGoals(), note: useNotes(), reminder: useReminders(),
    schedule: useSchedule(), list: useLists(), focus: useFocus()
  };
  useEffect(() => { store = value; });
  useEffect(() => { mounts += 1; }, []);
  return null;
}

async function renderProviders() {
  render(
    <AuthProvider>
      <ActivityProvider><GoalProvider><NoteProvider><ReminderProvider>
        <ScheduleProvider><ListProvider><FocusProvider>
          <Probe />
        </FocusProvider></ListProvider></ScheduleProvider>
      </ReminderProvider></NoteProvider></GoalProvider></ActivityProvider>
    </AuthProvider>
  );
  await act(async () => {});
}

async function renderApp(path) {
  window.history.pushState({}, '', path);
  render(<App />);
  await act(async () => {});
}

const shown = () => JSON.stringify([
  store.activity.activities, store.activity.focusLogs, store.goal.goals, store.note.notes,
  store.reminder.reminders, store.schedule.schedules, store.list.lists, store.focus.subjects
]);

// The pages load on demand: fetch the ones these tests open before they start
beforeAll(() => Promise.all([
  import('../../src/pages/Dashboard'),
  import('../../src/pages/DeepFocus'),
  import('../../src/pages/Login'),
  import('../../src/pages/Register')
]));

describe('changing accounts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mounts = 0;
    getDoc.mockReset().mockImplementation((ref) => Promise.resolve(storedFor(ref)));
    setDoc.mockReset().mockResolvedValue(undefined);
    addDoc.mockReset().mockResolvedValue({ id: 'new' });
    onSnapshot.mockReset().mockImplementation(() => vi.fn());
    vi.spyOn(firebaseAuth, 'onAuthStateChanged').mockImplementation((auth, cb) => {
      authChanged = cb;
      cb(userA);
      return vi.fn();
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows none of the first account to the second, and writes only the new items to it', async () => {
    await renderProviders();
    expect(shown().match(/A-secret/g).length).toBeGreaterThan(7);

    await signIn(userB);
    expect(shown()).not.toContain('A-secret');

    await act(async () => {
      await store.activity.addActivity('B activity');
      await store.goal.addGoal('B goal');
      await store.note.addNote('B note', 'body', 'general');
      await store.reminder.addReminder('B reminder');
      await store.schedule.scheduleActivity('b1', '2026-12-23');
      await store.list.addList('B list');
      await store.focus.saveLists(() => ({ subjects: ['B subject'] }));
    });

    expect(writesTo('user-b')).toContain('B subject');
    expect(writesTo('user-b')).not.toContain('A-secret');
  });

  it('keeps a late failure of the first account from bringing its data back', async () => {
    await renderProviders();
    let rejectWrite;
    setDoc.mockImplementationOnce(() => new Promise((resolve, reject) => { rejectWrite = reject; }));
    let failed;
    await act(async () => { failed = store.goal.addGoal('A-secret second goal').catch(() => 'failed'); });

    await signIn(null);
    await signIn(userB);
    await act(async () => {
      rejectWrite(new Error('offline'));
      await failed;
    });

    expect(shown()).not.toContain('A-secret');
  });

  it('keeps the app mounted when the same account is reported again or signs in again', async () => {
    await renderProviders();

    await signIn({ ...userA });
    await signIn(null);
    await signIn(userA);

    expect(mounts).toBe(1);
  });

  it('drops an unsaved Dashboard note instead of saving it to the next account', async () => {
    await renderApp('/');
    const editor = () => screen.getByPlaceholderText('Write your note for this day');
    fireEvent.focus(editor());
    fireEvent.change(editor(), { target: { value: 'A-secret draft' } });

    await signIn(userB);
    expect(editor()).toHaveValue('');
    await act(async () => { fireEvent.blur(editor()); });

    expect(writesTo('user-b')).not.toContain('A-secret');
  });

  it('drops a running focus session instead of recording it for the next account', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await renderApp('/deep-focus');
    await act(async () => { document.getElementById('deep-primary-btn').click(); });
    vi.setSystemTime(Date.now() + 60000);

    await signIn(userB);
    expect(document.getElementById('deep-primary-btn')).toHaveTextContent('START');
    await act(async () => { document.getElementById('deep-secondary-btn').click(); });

    expect(addDoc.mock.calls.filter(([ref]) => ref.path.startsWith('users/user-b/'))).toEqual([]);
  });

  it('lands on the dashboard when another account signs in from the login page', async () => {
    vi.spyOn(firebaseAuth, 'signInWithEmailAndPassword').mockImplementation(async () => {
      authChanged(userB);
      return { user: userB };
    });
    await renderApp('/');
    await signIn(null);
    expect(window.location.pathname).toBe('/login');

    fireEvent.change(screen.getByPlaceholderText('Email'), { target: { value: userB.email } });
    fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'not-a-real-password' } });
    await act(async () => { document.querySelector('#login-form button[type="submit"]').click(); });

    expect(window.location.pathname).toBe('/');
    expect(screen.getByPlaceholderText('Write your note for this day')).toBeInTheDocument();
  });
  it('records consent and lands on the dashboard when another account registers', async () => {
    vi.spyOn(firebaseAuth, 'createUserWithEmailAndPassword').mockImplementation(async () => {
      authChanged(userB);
      return { user: userB };
    });
    await renderApp('/');
    await signIn(null);
    await act(async () => { screen.getByRole('link', { name: 'Register' }).click(); });

    fireEvent.change(screen.getByPlaceholderText('Email'), { target: { value: userB.email } });
    fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'not-a-real-password' } });
    fireEvent.change(screen.getByPlaceholderText('Confirm Password'), { target: { value: 'not-a-real-password' } });
    fireEvent.click(screen.getByRole('checkbox'));
    await act(async () => { document.querySelector('#register-form button[type="submit"]').click(); });

    expect(window.location.pathname).toBe('/');
    expect(writesTo('user-b')).toContain('"agreed_to_terms":true');
    expect(writesTo('user-b')).not.toContain('A-secret');
  });

  describe('terms consent', () => {
    const snapshot = (data) => ({ exists: () => true, data: () => data });
    const renderAuth = async () => {
      render(<AuthProvider><AuthProbe /></AuthProvider>);
      await act(async () => {});
    };

    it('forgets the first account at once, and ignores its read when it arrives late', async () => {
      let finishA;
      let finishB;
      getDoc.mockReset().mockImplementation((ref) => new Promise((resolve) => {
        if (ref.id === 'user-a') finishA = resolve; else finishB = resolve;
      }));
      await renderAuth();

      await signIn(userB);
      await act(async () => { finishB(snapshot({ agreed_to_terms: false, terms_version: 'b' })); });
      await act(async () => { finishA(snapshot({ agreed_to_terms: true, terms_version: 'a' })); });

      expect(auth.agreedToTerms).toBe(false);
      expect(auth.userProfile.terms_version).toBe('b');
    });

    it('holds no consent or profile of the first account while the second is being read', async () => {
      getDoc.mockReset().mockImplementation((ref) => (ref.id === 'user-a'
        ? Promise.resolve(snapshot({ agreed_to_terms: true, terms_version: 'a' }))
        : new Promise(() => {})));
      await renderAuth();
      expect(auth.agreedToTerms).toBe(true);

      await signIn(userB);

      expect([auth.agreedToTerms, auth.userProfile, auth.termsVersion, auth.agreedToTermsAt]).toEqual([false, null, null, null]);
    });

    it('does not mark the second account as agreed when the first one\'s accept finishes late', async () => {
      getDoc.mockReset().mockResolvedValue(snapshot({ agreed_to_terms: false }));
      let finishAccept;
      setDoc.mockImplementationOnce(() => new Promise((resolve) => { finishAccept = resolve; }));
      await renderAuth();
      let accepted;
      await act(async () => { accepted = auth.acceptTerms('2'); });

      await signIn(userB);
      await act(async () => {
        finishAccept();
        await accepted;
      });

      expect(auth.agreedToTerms).toBe(false);
    });
  });
});
