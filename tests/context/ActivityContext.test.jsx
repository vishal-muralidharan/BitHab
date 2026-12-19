import { useEffect } from 'react';
import { render, screen, act } from '@testing-library/react';
import { ActivityProvider, useActivities } from '../../src/context/ActivityContext';
import { AuthProvider } from '../../src/context/AuthContext';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as firestore from 'firebase/firestore';

function ActivityConsumer() {
  const { 
    activities, 
    addActivity, 
    editActivity, 
    deleteActivity,
    addSubActivity,
    editSubActivity,
    deleteSubActivity
  } = useActivities();

  return (
    <div>
      <div data-testid="count">{activities.length}</div>
      <ul>
        {activities.map(a => (
          <li key={a.id} data-testid={`activity-${a.id}`}>
            <span>{a.name}</span>
            <span data-testid={`sub-count-${a.id}`}>{a.subActivities?.length || 0}</span>
            <button onClick={() => editActivity(a.id, `${a.name} Updated`)}>Edit Act</button>
            <button onClick={() => deleteActivity(a.id)}>Delete Act</button>
            <button onClick={() => addSubActivity(a.id, 'Sub 1', '#ff0000')}>Add Sub</button>
            {a.subActivities?.map(sub => (
              <div key={sub.id} data-testid={`sub-${sub.id}`}>
                <span>{sub.name}</span>
                <button onClick={() => editSubActivity(a.id, sub.id, `${sub.name} Edited`, '#00ff00')}>Edit Sub</button>
                <button onClick={() => deleteSubActivity(a.id, sub.id)}>Delete Sub</button>
              </div>
            ))}
          </li>
        ))}
      </ul>
      <button onClick={() => addActivity('Exercise')}>Add Exercise</button>
    </div>
  );
}

describe('ActivityContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('manages activities and subactivities lifecycle', async () => {
    render(
      <AuthProvider>
        <ActivityProvider>
          <ActivityConsumer />
        </ActivityProvider>
      </AuthProvider>
    );

    // Initial count
    expect(screen.getByTestId('count')).toHaveTextContent('0');

    // Add activity
    await act(async () => {
      screen.getByText('Add Exercise').click();
    });
    expect(screen.getByTestId('count')).toHaveTextContent('1');
    expect(screen.getByText('Exercise')).toBeInTheDocument();

    // Edit activity
    await act(async () => {
      screen.getByText('Edit Act').click();
    });
    expect(screen.getByText('Exercise Updated')).toBeInTheDocument();

    // Add subactivity
    await act(async () => {
      screen.getByText('Add Sub').click();
    });
    expect(screen.getByText('Sub 1')).toBeInTheDocument();

    // Edit subactivity
    await act(async () => {
      screen.getByText('Edit Sub').click();
    });
    expect(screen.getByText('Sub 1 Edited')).toBeInTheDocument();

    // Delete subactivity
    await act(async () => {
      screen.getByText('Delete Sub').click();
    });
    expect(screen.queryByText('Sub 1 Edited')).not.toBeInTheDocument();

    // Delete activity
    await act(async () => {
      screen.getByText('Delete Act').click();
    });
    expect(screen.getByTestId('count')).toHaveTextContent('0');
  });

  it('rejects a 950000-byte write before setDoc is called and keeps the state', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let ctx;
    function Capture() {
      const value = useActivities();
      useEffect(() => {
        ctx = value;
      });
      return null;
    }
    render(
      <AuthProvider>
        <ActivityProvider>
          <Capture />
        </ActivityProvider>
      </AuthProvider>
    );
    await act(async () => {});
    firestore.setDoc.mockClear();

    let caught;
    await act(async () => {
      try {
        await ctx.addActivity('x'.repeat(950000));
      } catch (err) {
        caught = err;
      }
    });

    expect(caught?.code).toBe('storage-limit');
    expect(firestore.setDoc).not.toHaveBeenCalled();
    expect(ctx.activities).toHaveLength(0);
  });

  describe('serialized writes', () => {
    async function renderCapture() {
      let ctx;
      function Capture() {
        const value = useActivities();
        useEffect(() => {
          ctx = value;
        });
        return null;
      }
      render(
        <AuthProvider>
          <ActivityProvider>
            <Capture />
          </ActivityProvider>
        </AuthProvider>
      );
      await act(async () => {});
      firestore.setDoc.mockClear();
      return () => ctx;
    }

    it('keeps both changes when two are made in the same tick, in the last written payload', async () => {
      const get = await renderCapture();

      await act(async () => {
        get().addActivity('First');
        get().addActivity('Second');
      });

      const calls = firestore.setDoc.mock.calls;
      expect(calls).toHaveLength(2);
      const last = calls[calls.length - 1][1].activities;
      expect(last.map(item => item.name)).toEqual(['First', 'Second']);
      expect(get().activities.map(item => item.name)).toEqual(['First', 'Second']);
    });

    it('updates the screen before setDoc resolves', async () => {
      const get = await renderCapture();
      firestore.setDoc.mockImplementationOnce(() => new Promise(() => {}));

      await act(async () => {
        get().addActivity('Offline');
      });

      expect(get().activities.map(item => item.name)).toEqual(['Offline']);
    });

    it('rolls the change back and rejects when the write fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const get = await renderCapture();
      firestore.setDoc.mockRejectedValueOnce(new Error('write failed'));

      let caught;
      await act(async () => {
        try {
          await get().addActivity('Doomed');
        } catch (err) {
          caught = err;
        }
      });

      expect(caught?.message).toBe('write failed');
      expect(get().activities).toHaveLength(0);
    });

    it('keeps focus logs written in the same tick', async () => {
      const get = await renderCapture();

      await act(async () => {
        get().logFocusSession('a1', 60);
        get().logFocusSession('a1', 120);
      });

      const calls = firestore.setDoc.mock.calls;
      expect(calls).toHaveLength(2);
      expect(calls[calls.length - 1][1].focusLogs.map(l => l.duration)).toEqual([60, 120]);
    });
  });
});
