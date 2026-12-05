import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as firestore from 'firebase/firestore';

// The user comes from a mock, so a test can sign out by changing it and rendering again.
const auth = vi.hoisted(() => ({ user: null }));
vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({ currentUser: auth.user }),
}));

import { ReminderProvider, useReminders } from '../../src/context/ReminderContext';
import { ActivityProvider, useActivities } from '../../src/context/ActivityContext';
import { GoalProvider, useGoals } from '../../src/context/GoalContext';
import { ListProvider, useLists } from '../../src/context/ListContext';
import { NoteProvider, useNotes } from '../../src/context/NoteContext';
import { ScheduleProvider, useSchedule } from '../../src/context/ScheduleContext';

const DATA = {
  reminders: [{ id: 'r1', text: 'Call dentist', date: '2026-11-01', time: '10:00', completed: false }],
  activities: [{ id: 'a1', name: 'Run', category: 'Fitness' }],
  focusLogs: [{ id: 'f1', activityId: 'a1', duration: 25 }],
  goals: [{ id: 'g1', title: 'Read', current: 1, target: 5 }],
  lists: [{ id: 'l1', title: 'Groceries', type: 'checklist', items: [{ id: 'i1', text: 'Milk' }] }],
  notes: [{ id: 'n1', content: 'hello', date: '2026-11-01', type: 'daily' }],
  schedules: { '2026-11-01': ['a1'] },
};

const CASES = [
  { name: 'ReminderContext', Provider: ReminderProvider, useRead: function useProbe() { const v = useReminders(); return [v.reminders.length, v.loading]; } },
  { name: 'ActivityContext', Provider: ActivityProvider, useRead: function useProbe() { const v = useActivities(); return [v.activities.length + v.focusLogs.length, v.loading]; } },
  { name: 'GoalContext', Provider: GoalProvider, useRead: function useProbe() { const v = useGoals(); return [v.goals.length, v.loading]; } },
  { name: 'ListContext', Provider: ListProvider, useRead: function useProbe() { const v = useLists(); return [v.lists.length, v.loading]; } },
  { name: 'NoteContext', Provider: NoteProvider, useRead: function useProbe() { const v = useNotes(); return [v.notes.length, v.loading]; } },
  { name: 'ScheduleContext', Provider: ScheduleProvider, useRead: function useProbe() { const v = useSchedule(); return [Object.keys(v.schedules).length, v.loading]; } },
];

function tree(Provider, useRead) {
  function Probe() {
    const [count, loading] = useRead();
    return (
      <div>
        <span data-testid="count">{count}</span>
        <span data-testid="loading">{String(loading)}</span>
      </div>
    );
  }
  return (
    <Provider>
      <Probe />
    </Provider>
  );
}

const snapshot = () => ({ exists: () => true, data: () => DATA });

describe.each(CASES)('$name when the user signs out', ({ Provider, useRead }) => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = null;
    firestore.getDoc.mockImplementation(() => Promise.resolve(snapshot()));
    firestore.onSnapshot.mockImplementation((ref, callback) => {
      callback(snapshot());
      return () => {};
    });
  });

  it('is empty and not loading when nobody is signed in', async () => {
    await act(async () => {
      render(tree(Provider, useRead));
    });
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    expect(screen.getByTestId('loading')).toHaveTextContent('false');
    expect(firestore.getDoc).not.toHaveBeenCalled();
  });

  it('loads the data of a signed-in user', async () => {
    auth.user = { uid: 'user-a' };
    await act(async () => {
      render(tree(Provider, useRead));
    });
    expect(Number(screen.getByTestId('count').textContent)).toBeGreaterThan(0);
    expect(screen.getByTestId('loading')).toHaveTextContent('false');
  });

  it('clears the data of the user who signed out', async () => {
    auth.user = { uid: 'user-a' };
    let view;
    await act(async () => {
      view = render(tree(Provider, useRead));
    });
    expect(Number(screen.getByTestId('count').textContent)).toBeGreaterThan(0);

    auth.user = null;
    await act(async () => {
      view.rerender(tree(Provider, useRead));
    });
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    expect(screen.getByTestId('loading')).toHaveTextContent('false');
  });

  it('shows no stale data of the first user while the second user signs in', async () => {
    auth.user = { uid: 'user-a' };
    let view;
    await act(async () => {
      view = render(tree(Provider, useRead));
    });
    auth.user = null;
    await act(async () => {
      view.rerender(tree(Provider, useRead));
    });
    // The second user has an empty document.
    firestore.getDoc.mockImplementation(() => Promise.resolve({ exists: () => false, data: () => ({}) }));
    firestore.onSnapshot.mockImplementation((ref, callback) => {
      callback({ exists: () => false, data: () => ({}) });
      return () => {};
    });
    auth.user = { uid: 'user-b' };
    await act(async () => {
      view.rerender(tree(Provider, useRead));
    });
    expect(screen.getByTestId('count')).toHaveTextContent('0');
  });
});
