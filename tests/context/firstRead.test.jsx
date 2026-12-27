import { useEffect } from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getDoc, getDocs, setDoc, deleteDoc, onSnapshot } from '../../src/api/documents';

// The user comes from a mock, so a test can sign out by changing it and rendering again.
const auth = vi.hoisted(() => ({ user: null }));
vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({ currentUser: auth.user }),
}));

import { ActivityProvider, useActivities } from '../../src/context/ActivityContext';
import { GoalProvider, useGoals } from '../../src/context/GoalContext';
import { ListProvider, useLists } from '../../src/context/ListContext';
import { ReminderProvider, useReminders } from '../../src/context/ReminderContext';
import { NoteProvider, useNotes } from '../../src/context/NoteContext';
import { ScheduleProvider, useSchedule } from '../../src/context/ScheduleContext';
import Lists from '../../src/pages/Lists';
import Dashboard from '../../src/pages/Dashboard';
import Activities from '../../src/pages/Activities';

const DAY = '2026-12-23';

// Each case: how to add one item, what is shown, what is stored, and what a write sends
const CASES = [
  { name: 'ActivityContext', Provider: ActivityProvider, useStore: useActivities, add: s => s.addActivity('new'),
    shown: s => s.activities.map(a => a.name), stored: { activities: [{ id: 'a1', name: 'stored' }] }, sent: d => d.activities.map(a => a.name) },
  { name: 'GoalContext', Provider: GoalProvider, useStore: useGoals, add: s => s.addGoal('new'),
    shown: s => s.goals.map(g => g.name), stored: { goals: [{ id: 'g1', name: 'stored' }] }, sent: d => d.goals.map(g => g.name) },
  { name: 'ListContext', Provider: ListProvider, useStore: useLists, add: s => s.addList('new'),
    shown: s => s.lists.map(l => l.title), stored: { lists: [{ id: 'l1', title: 'stored' }] }, sent: d => d.lists.map(l => l.title) },
  { name: 'ReminderContext', Provider: ReminderProvider, useStore: useReminders, add: s => s.addReminder('new', DAY, '09:00'),
    shown: s => s.reminders.map(r => r.text), stored: { reminders: [{ id: 'r1', text: 'stored' }] }, sent: d => d.reminders.map(r => r.text) },
  { name: 'NoteContext', Provider: NoteProvider, useStore: useNotes, add: s => s.addNote('new', '', 'general'),
    shown: s => s.notes.map(n => n.title), stored: { notes: [{ id: 'n1', type: 'general', title: 'stored' }] }, sent: d => d.notes.map(n => n.title) },
  { name: 'ScheduleContext', Provider: ScheduleProvider, useStore: useSchedule, add: s => s.scheduleActivity('new', DAY),
    shown: s => Object.values(s.schedules).flat(), stored: { schedules: { '2026-01-01': ['stored'] } }, sent: d => Object.values(d.schedules).flat() },
];

const snapshot = (data, fromCache = false) => ({ exists: () => Boolean(data), data: () => data ?? {}, metadata: { fromCache } });
const never = () => new Promise(() => {});

let store;
let pushSnapshot;

async function renderStore({ Provider, useStore }) {
  function Probe() {
    const value = useStore();
    useEffect(() => { store = value; });
    return null;
  }
  const tree = () => <Provider><Probe /></Provider>;
  let view;
  await act(async () => { view = render(tree()); });
  return async (user) => {
    auth.user = user;
    await act(async () => { view.rerender(tree()); });
  };
}

async function refused(change) {
  let error;
  await act(async () => { await change().catch((err) => { error = err; }); });
  // Nothing may be written: a write made now would not hold the stored items
  expect(setDoc).not.toHaveBeenCalled();
  expect(error?.code).toBe('not-loaded');
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.user = { uid: 'user-a' };
  pushSnapshot = null;
  getDoc.mockReset();
  setDoc.mockReset().mockResolvedValue(undefined);
  deleteDoc.mockReset().mockResolvedValue(undefined);
  getDocs.mockReset().mockResolvedValue({ docs: [], empty: true, forEach: () => {} });
  // Silent until a test sends one: the default mock answers at once
  onSnapshot.mockReset().mockImplementation((ref, next) => { pushSnapshot = next; return () => {}; });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe.each(CASES)('$name before the stored data is read', ({ add, shown, stored, sent, ...provider }) => {
  const written = () => setDoc.mock.calls.filter(([ref]) => ref.path === 'users/user-a');

  it.each([
    ['while the read is running', never],
    ['after the read failed', () => Promise.reject(new Error('offline'))],
  ])('refuses a change %s', async (_, read) => {
    getDoc.mockImplementation(read);
    await renderStore(provider);

    await refused(() => add(store));

    expect(shown(store)).toEqual([]);
  });

  it('adds to the stored items once the read succeeded', async () => {
    getDoc.mockResolvedValue(snapshot(stored));
    await renderStore(provider);

    await act(async () => { await add(store); });

    expect(sent(written()[0][1]).sort()).toEqual(['new', 'stored']);
  });

  it('does not take an empty cached answer for the stored data', async () => {
    getDoc.mockImplementation(never);
    await renderStore(provider);
    await act(async () => { pushSnapshot(snapshot(null, true)); });

    await refused(() => add(store));
  });

  it('refuses again after signing out and back in, until the data is read again', async () => {
    getDoc.mockResolvedValueOnce(snapshot(stored)).mockImplementation(never);
    const signIn = await renderStore(provider);

    await signIn(null);
    await signIn({ uid: 'user-a' });

    await refused(() => add(store));
  });
});

describe.each(CASES.slice(0, 4))('$name after a failed read', ({ add, stored, sent, ...provider }) => {
  it('accepts changes once the server answers the listener', async () => {
    getDoc.mockRejectedValue(new Error('offline'));
    await renderStore(provider);

    await act(async () => { pushSnapshot(snapshot(stored)); });
    await act(async () => { await add(store); });

    expect(sent(setDoc.mock.calls[0][1]).sort()).toEqual(['new', 'stored']);
  });
});

describe('other changes before the stored data is read', () => {
  it('deletes no note document', async () => {
    getDoc.mockImplementation(never);
    await renderStore(CASES[4]);

    await refused(() => store.deleteNote('n1'));
    expect(deleteDoc).not.toHaveBeenCalled();
  });

  it('does not report a removal from the schedule as done', async () => {
    getDoc.mockImplementation(never);
    await renderStore(CASES[5]);

    await refused(() => store.unscheduleActivity('a1', DAY));
    await refused(() => store.purgeTargets(['a1']));
    await refused(() => store.clearSchedulePattern(null));
  });

  it('keeps the schedule closed while the old logs are still being read', async () => {
    getDoc.mockResolvedValue(snapshot({}));
    getDocs.mockImplementation(never);
    await renderStore(CASES[5]);
    await act(async () => { pushSnapshot(snapshot({})); });

    await refused(() => store.toggleActivityLog('a1', DAY));
  });
});

// Notes and Schedule also read old sub-collections. Without them the lists are not the stored ones.
describe.each(CASES.slice(4))('$name when the old sub-collection cannot be read', ({ add, ...provider }) => {
  it.each([
    ['the read fails', () => Promise.reject(new Error('unavailable'))],
    ['only an empty cache answers', () => Promise.resolve({ docs: [], empty: true, forEach: () => {}, metadata: { fromCache: true } })],
  ])('refuses a change when %s', async (_, read) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    getDoc.mockResolvedValue(snapshot({}));
    getDocs.mockImplementation(read);
    await renderStore(provider);

    await refused(() => add(store));
  });
});

describe('pages before the stored data is read', () => {
  const page = (node) => (
    <MemoryRouter>
      <ActivityProvider><GoalProvider><NoteProvider><ReminderProvider>
        <ScheduleProvider><ListProvider>{node}</ListProvider></ScheduleProvider>
      </ReminderProvider></NoteProvider></GoalProvider></ActivityProvider>
    </MemoryRouter>
  );

  it('does not let the Dashboard note be typed over the stored one', async () => {
    let finishRead;
    getDoc.mockImplementation(() => new Promise((resolve) => { finishRead = finishRead || []; finishRead.push(resolve); }));
    await act(async () => { render(page(<Dashboard />)); });
    const editor = document.querySelector('.home-notes-editor');
    expect(editor).toBeDisabled();
    expect(editor).toHaveAttribute('placeholder', 'Loading your notes...');

    await act(async () => { finishRead.forEach(resolve => resolve(snapshot({}))); });
    expect(editor).toBeEnabled();
    expect(editor).toHaveAttribute('placeholder', 'Write your note for this day');
  });

  it('deletes no activity while the schedule is unread, so no schedule entry is left behind', async () => {
    getDoc.mockResolvedValue(snapshot({ activities: [{ id: 'a1', name: 'Run' }] }));
    // The old logs never arrive, so the schedule stays unread while the activities are ready
    getDocs.mockImplementation(never);
    await act(async () => { render(page(<Activities />)); });

    await act(async () => { screen.getByRole('button', { name: 'Delete activity' }).click(); });
    await act(async () => { screen.getByRole('button', { name: 'Yes' }).click(); });

    expect(setDoc).not.toHaveBeenCalled();
    expect(screen.getByText('Run')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('has not loaded');
  });

  it('gives a refused list title back', async () => {
    getDoc.mockImplementation(never);
    await act(async () => { render(page(<Lists />)); });
    await act(async () => { screen.getByRole('button', { name: /New List/i }).click(); });
    fireEvent.change(screen.getByPlaceholderText('List Title...'), { target: { value: 'Travel Packing' } });

    await act(async () => { screen.getByRole('button', { name: 'Create' }).click(); });

    expect(screen.getByPlaceholderText('List Title...')).toHaveValue('Travel Packing');
    expect(screen.getByRole('alert')).toHaveTextContent('has not loaded');
  });
});
