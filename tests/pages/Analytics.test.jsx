import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Analytics from '../../src/pages/Analytics';
import { AuthProvider } from '../../src/context/AuthContext';
import { GoalProvider } from '../../src/context/GoalContext';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { formatLocalDateStr } from '../../src/utils/date';
import * as firestore from 'firebase/firestore';

describe('Analytics Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders analytics charts, goal progress, and session summary metrics', async () => {
    const todayStr = formatLocalDateStr();
    const mockSessions = [
      { id: 's1', date: todayStr, duration: 45, subject: 'Math', completed: true },
      { id: 's2', date: todayStr, duration: 30, subject: 'Physics', completed: true }
    ];

    vi.spyOn(firestore, 'getDocs').mockResolvedValueOnce({
      forEach: (cb) => {
        mockSessions.forEach(s => cb({ id: s.id, data: () => s }));
      }
    });

    render(
      <MemoryRouter initialEntries={['/analytics']}>
        <AuthProvider>
          <GoalProvider>
            <Analytics />
          </GoalProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    expect(screen.getByRole('heading', { level: 3, name: 'Focus Analytics' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'This Week' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Subject Breakdown' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Goal Progress' })).toBeInTheDocument();

    // Check subjects breakdown rendered
    expect(screen.getByText('Math')).toBeInTheDocument();
    expect(screen.getByText('Physics')).toBeInTheDocument();
    expect(screen.getAllByText('45m')).toHaveLength(2);
    expect(screen.getByText('30m')).toBeInTheDocument();

    // Overview cards
    expect(screen.getByText('Focus Streak')).toBeInTheDocument();
    expect(screen.getByText('Total This Month')).toBeInTheDocument();
    expect(screen.getByText('1.3h')).toBeInTheDocument(); // 75 minutes = 1.3h
  });

  it('displays empty states gracefully when no sessions or goals exist', async () => {
    vi.spyOn(firestore, 'getDocs').mockResolvedValueOnce({
      forEach: () => {}
    });

    render(
      <MemoryRouter initialEntries={['/analytics']}>
        <AuthProvider>
          <GoalProvider>
            <Analytics />
          </GoalProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    expect(screen.getByText('No data available')).toBeInTheDocument();
    expect(screen.getByText('No active goals')).toBeInTheDocument();
    expect(screen.getByText('0.0h')).toBeInTheDocument();
  });

  describe('loading and error states', () => {
    function renderAnalytics() {
      return render(
        <MemoryRouter initialEntries={['/analytics']}>
          <AuthProvider>
            <GoalProvider>
              <Analytics />
            </GoalProvider>
          </AuthProvider>
        </MemoryRouter>
      );
    }

    it('shows a Loading row until the sessions arrive', async () => {
      let release;
      vi.spyOn(firestore, 'getDocs').mockReturnValueOnce(new Promise((resolve) => {
        release = () => resolve({ forEach: () => {} });
      }));

      renderAnalytics();
      await act(async () => {});

      expect(screen.getByRole('status')).toHaveTextContent('Loading...');
      expect(screen.queryByRole('heading', { level: 4, name: 'This Week' })).not.toBeInTheDocument();

      await act(async () => {
        release();
      });

      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 4, name: 'This Week' })).toBeInTheDocument();
    });

    it('shows an alert with Retry, not "No data available", when the query fails, and recovers on Retry', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const todayStr = formatLocalDateStr();
      const getDocs = vi.spyOn(firestore, 'getDocs');
      getDocs.mockRejectedValueOnce(new Error('query failed'));

      renderAnalytics();
      await act(async () => {});

      expect(screen.getByRole('alert')).toHaveTextContent('Could not load your focus sessions');
      expect(screen.queryByText('No data available')).not.toBeInTheDocument();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();

      getDocs.mockResolvedValueOnce({
        forEach: (cb) => cb({ id: 's1', data: () => ({ date: todayStr, duration: 45, subject: 'Math' }) })
      });
      await act(async () => {
        screen.getByRole('button', { name: 'Retry' }).click();
      });

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByText('Math')).toBeInTheDocument();
    });
  });

  describe.each([
    ['Asia/Kolkata', 0, 30],
    ['America/Los_Angeles', 23, 30]
  ])('in %s at %i:%i', (zone, hour, minute) => {
    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllEnvs();
    });

    it('counts a session of today under today, and in the streak', async () => {
      vi.stubEnv('TZ', zone);
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 0, 14, hour, minute)); // a Wednesday
      vi.spyOn(firestore, 'getDocs').mockResolvedValueOnce({
        forEach: (cb) => cb({ id: 's1', data: () => ({ date: '2026-01-14', duration: 45, subject: 'Math' }) })
      });

      const { container } = render(
        <MemoryRouter initialEntries={['/analytics']}>
          <AuthProvider>
            <GoalProvider>
              <Analytics />
            </GoalProvider>
          </AuthProvider>
        </MemoryRouter>
      );
      await act(async () => {});

      expect(container.querySelector('[data-day="Wed"] .time-label')).toHaveTextContent('45m');
      expect(container.querySelector('#focus-streak')).toHaveTextContent('1 day');
    });
  });
});
