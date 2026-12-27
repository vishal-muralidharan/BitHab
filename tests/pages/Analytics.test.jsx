import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Analytics from '../../src/pages/Analytics';
import { AuthProvider } from '../../src/context/AuthContext';
import { GoalProvider } from '../../src/context/GoalContext';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { formatLocalDateStr } from '../../src/utils/date';
import * as firestore from '../../src/api/documents';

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
    expect(screen.getByRole('heading', { level: 4, name: 'Subject Breakdown (last 90 days)' })).toBeInTheDocument();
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

    // A bar is a share of its track, which has the height (a percentage of the day column showed as a flat line)
    const bars = [...document.querySelectorAll('.week-chart .bar-track > .bar')];
    expect(bars).toHaveLength(7);
    expect(bars.map(bar => bar.style.height).sort()).toEqual(['0%', '0%', '0%', '0%', '0%', '0%', '100%']);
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

  describe('what it downloads', () => {
    // A Wednesday; 90 days counting this one start on 2025-10-17
    const NOW = new Date(2026, 0, 14, 12, 0);

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOW);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    const snapshot = (sessions) => ({
      forEach: (cb) => sessions.forEach((s, i) => cb({ id: `s${i}`, data: () => s }))
    });

    // One session a day, the newest one `from` days ago
    const daily = (count, from = 0) => Array.from({ length: count }, (_, i) => {
      const day = new Date(NOW);
      day.setDate(day.getDate() - from - i);
      return { date: formatLocalDateStr(day), duration: 10 };
    });

    async function renderWith(recent, longest = []) {
      vi.spyOn(firestore, 'getDocs')
        .mockResolvedValueOnce(snapshot(recent))
        .mockResolvedValueOnce(snapshot(longest));
      const view = render(
        <MemoryRouter initialEntries={['/analytics']}>
          <AuthProvider>
            <GoalProvider>
              <Analytics />
            </GoalProvider>
          </AuthProvider>
        </MemoryRouter>
      );
      await act(async () => {});
      return view.container;
    }

    it('asks for the last 90 days and the single longest session, without a userId filter', async () => {
      await renderWith([]);

      expect(firestore.where.mock.calls).toEqual([['date', '>=', '2025-10-17']]);
      expect(firestore.getDocs).toHaveBeenCalledTimes(2);
    });

    it('shows the longest session ever, also when it is older than the window', async () => {
      const container = await renderWith(daily(1), [{ date: '2024-03-01', duration: 200 }]);

      expect(container.querySelector('#longest-session')).toHaveTextContent('3h 20m');
    });

    it.each([
      ['a streak that fills the window', daily(90), '90+ days'],
      ['a full window when today has no session yet', daily(89, 1), '89+ days'],
      ['a streak that ends inside the window', daily(89), '89 days']
    ])('shows %s', async (_name, recent, expected) => {
      const container = await renderWith(recent);

      expect(container.querySelector('#focus-streak').textContent).toBe(expected);
    });
  });
});
