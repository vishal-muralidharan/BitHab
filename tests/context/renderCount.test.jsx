import { memo } from 'react';
import { render, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getDoc, onSnapshot } from '../../src/api/documents';
import { AuthProvider, useAuth } from '../../src/context/AuthContext';
import { ActivityProvider, useActivities } from '../../src/context/ActivityContext';
import { GoalProvider, useGoals } from '../../src/context/GoalContext';
import { ReminderProvider, useReminders } from '../../src/context/ReminderContext';
import { ListProvider, useLists } from '../../src/context/ListContext';

const cases = [
  ['AuthContext', ({ children }) => children, useAuth],
  ['ActivityContext', ActivityProvider, useActivities],
  ['GoalContext', GoalProvider, useGoals],
  ['ReminderContext', ReminderProvider, useReminders],
  ['ListContext', ListProvider, useLists]
];

describe('context values', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getDoc.mockResolvedValue({ exists: () => true, data: () => ({}) });
    onSnapshot.mockImplementation(() => vi.fn());
  });

  it.each(cases)('%s does not redraw its consumers when the provider renders with nothing new', async (_name, Provider, useValue) => {
    let renders = 0;
    const Consumer = memo(function Consumer() {
      useValue();
      renders += 1;
      return null;
    });
    const tree = () => (
      <AuthProvider>
        <Provider>
          <Consumer />
        </Provider>
      </AuthProvider>
    );

    const { rerender } = render(tree());
    await act(async () => {});
    const before = renders;

    await act(async () => { rerender(tree()); });

    expect(renders).toBe(before);
  });
});
