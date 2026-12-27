import { useEffect } from 'react';
import { render, screen, act } from '@testing-library/react';
import { GoalProvider, useGoals } from '../../src/context/GoalContext';
import { AuthProvider } from '../../src/context/AuthContext';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';

function GoalConsumer() {
  const { 
    goals, 
    addGoal, 
    editGoal, 
    deleteGoal,
    toggleGoal,
    addSubgoal,
    toggleSubgoal,
    editSubgoal,
    deleteSubgoal
  } = useGoals();

  return (
    <div>
      <div data-testid="goals-count">{goals.length}</div>
      <ul>
        {goals.map(g => (
          <li key={g.id} data-testid={`goal-${g.id}`}>
            <span data-testid={`goal-name-${g.id}`}>{g.name}</span>
            <span data-testid={`goal-status-${g.id}`}>{g.completed ? 'completed' : 'pending'}</span>
            <button onClick={() => toggleGoal(g.id)}>Toggle Goal</button>
            <button onClick={() => editGoal(g.id, `${g.name} Renamed`)}>Edit Goal</button>
            <button onClick={() => deleteGoal(g.id)}>Delete Goal</button>
            <button onClick={() => addSubgoal(g.id, 'Sub Step 1')}>Add Subgoal</button>
            
            <ul data-testid={`subgoals-${g.id}`}>
              {g.subgoals?.map(sg => (
                <li key={sg.id} data-testid={`subgoal-${sg.id}`}>
                  <span>{sg.name}</span>
                  <span data-testid={`sub-status-${sg.id}`}>{sg.completed ? 'done' : 'open'}</span>
                  <button onClick={() => toggleSubgoal(g.id, sg.id)}>Toggle Sub</button>
                  <button onClick={() => editSubgoal(g.id, sg.id, `${sg.name} Updated`)}>Edit Sub</button>
                  <button onClick={() => deleteSubgoal(g.id, sg.id)}>Delete Sub</button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <button onClick={() => addGoal('Read 20 pages')}>Add Goal</button>
    </div>
  );
}

describe('GoalContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('handles goal creation, toggling, editing, and deletion', async () => {
    render(
      <AuthProvider>
        <GoalProvider>
          <GoalConsumer />
        </GoalProvider>
      </AuthProvider>
    );

    expect(screen.getByTestId('goals-count')).toHaveTextContent('0');

    // Add goal
    await act(async () => {
      screen.getByText('Add Goal').click();
    });
    expect(screen.getByTestId('goals-count')).toHaveTextContent('1');
    expect(screen.getByText('Read 20 pages')).toBeInTheDocument();

    // Toggle goal completion
    await act(async () => {
      screen.getByText('Toggle Goal').click();
    });
    expect(screen.getByText('completed')).toBeInTheDocument();

    // Edit goal
    await act(async () => {
      screen.getByText('Edit Goal').click();
    });
    expect(screen.getByText('Read 20 pages Renamed')).toBeInTheDocument();

    // Add subgoal
    await act(async () => {
      screen.getByText('Add Subgoal').click();
    });
    expect(screen.getByText('Sub Step 1')).toBeInTheDocument();
    expect(screen.getByText('open')).toBeInTheDocument();

    // Toggle subgoal
    await act(async () => {
      screen.getByText('Toggle Sub').click();
    });
    expect(screen.getByText('done')).toBeInTheDocument();

    // Edit subgoal
    await act(async () => {
      screen.getByText('Edit Sub').click();
    });
    expect(screen.getByText('Sub Step 1 Updated')).toBeInTheDocument();

    // Delete subgoal
    await act(async () => {
      screen.getByText('Delete Sub').click();
    });
    expect(screen.queryByText('Sub Step 1 Updated')).not.toBeInTheDocument();

    // Delete goal
    await act(async () => {
      screen.getByText('Delete Goal').click();
    });
    expect(screen.getByTestId('goals-count')).toHaveTextContent('0');
  });

  it('normalizes legacy Firestore schema with title and current/target counts', async () => {
    const legacyGoal = {
      id: 'legacy_1',
      title: 'Legacy Fitness Goal',
      current: 10,
      target: 10,
      subgoals: [{ id: 'sub_legacy', name: 'Morning run' }]
    };

    vi.spyOn(firestore, 'getDoc')
      .mockResolvedValueOnce({ exists: () => false, data: () => ({ agreed_to_terms: true }) })
      .mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        goals: [legacyGoal]
      })
    });

    render(
      <AuthProvider>
        <GoalProvider>
          <GoalConsumer />
        </GoalProvider>
      </AuthProvider>
    );

    // Wait for loadGoals effect
    await act(async () => {});

    expect(screen.getByTestId('goals-count')).toHaveTextContent('1');
    expect(screen.getByText('Legacy Fitness Goal')).toBeInTheDocument();
    expect(screen.getByText('completed')).toBeInTheDocument();
    expect(screen.getByText('Morning run')).toBeInTheDocument();
  });

  describe('serialized writes', () => {
    async function renderCapture() {
      let ctx;
      function Capture() {
        const value = useGoals();
        useEffect(() => {
          ctx = value;
        });
        return null;
      }
      render(
        <AuthProvider>
          <GoalProvider>
            <Capture />
          </GoalProvider>
        </AuthProvider>
      );
      await act(async () => {});
      firestore.setDoc.mockClear();
      return () => ctx;
    }

    it('keeps both changes when two are made in the same tick, in the last written payload', async () => {
      const get = await renderCapture();

      await act(async () => {
        get().addGoal('First');
        get().addGoal('Second');
      });

      const calls = firestore.setDoc.mock.calls;
      expect(calls).toHaveLength(2);
      const last = calls[calls.length - 1][1].goals;
      expect(last.map(item => item.name)).toEqual(['First', 'Second']);
      expect(get().goals.map(item => item.name)).toEqual(['First', 'Second']);
    });

    it('updates the screen before setDoc resolves', async () => {
      const get = await renderCapture();
      firestore.setDoc.mockImplementationOnce(() => new Promise(() => {}));

      await act(async () => {
        get().addGoal('Offline');
      });

      expect(get().goals.map(item => item.name)).toEqual(['Offline']);
    });

    it('rolls the change back and rejects when the write fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const get = await renderCapture();
      firestore.setDoc.mockRejectedValueOnce(new Error('write failed'));

      let caught;
      await act(async () => {
        try {
          await get().addGoal('Doomed');
        } catch (err) {
          caught = err;
        }
      });

      expect(caught?.message).toBe('write failed');
      expect(get().goals).toHaveLength(0);
    });
  });
});
