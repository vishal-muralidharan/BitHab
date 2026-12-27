import { render, screen, act, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ScheduleActivities from '../../src/pages/ScheduleActivities';
import { ActivityProvider } from '../../src/context/ActivityContext';
import { ScheduleProvider, formatLocalDateStr } from '../../src/context/ScheduleContext';
import { AuthProvider } from '../../src/context/AuthContext';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';
import { addDays } from '../../src/utils/date';

function renderSchedulePage(state) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/schedule-activities', state }]}>
      <AuthProvider>
        <ActivityProvider>
          <ScheduleProvider>
            <Routes>
              <Route path="/schedule-activities" element={<ScheduleActivities />} />
              <Route path="/activities" element={<div data-testid="activities-page">Activities Page</div>} />
            </Routes>
          </ScheduleProvider>
        </ActivityProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('ScheduleActivities Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(firestore, 'getDoc').mockResolvedValue({ exists: () => false, data: () => ({}) });
    vi.spyOn(firestore, 'onSnapshot').mockImplementation((_ref, callback) => {
      callback({ exists: () => true, data: () => ({}) });
      return vi.fn();
    });
  });

  it('renders schedule activities page and handles back navigation', async () => {
    renderSchedulePage();

    await act(async () => {});

    expect(screen.getByRole('heading', { level: 1, name: 'Schedule Activities' })).toBeInTheDocument();
    expect(screen.getByText('Select an activity to schedule:')).toBeInTheDocument();

    const backBtn = screen.getByRole('button', { name: /Back/i });
    await act(async () => {
      backBtn.click();
    });

    expect(screen.getByTestId('activities-page')).toBeInTheDocument();
  });

  it('selects an activity and toggles calendar date to schedule it', async () => {
    vi.spyOn(firestore, 'getDoc').mockResolvedValue({
      exists: () => true,
      data: () => ({
        activities: [{ id: 'act_swimming', name: 'Swimming', subActivities: [] }],
        schedules: {},
        logs: {}
      })
    });

    renderSchedulePage();

    await act(async () => {});

    const activityBtn = screen.getByRole('button', { name: /Swimming/i });
    await act(async () => {
      activityBtn.click();
    });

    const day15 = screen.getByText('15').closest('.calendar-day');
    expect(day15).not.toHaveClass('scheduled');

    await act(async () => {
      day15.click();
    });

    expect(day15).toHaveClass('scheduled');
    expect(screen.getByText('Activity scheduled successfully')).toBeInTheDocument();
  });

  it('counts days logged without a schedule as completed, and keeps them out of the rate', async () => {
    vi.spyOn(firestore, 'getDoc').mockResolvedValue({
      exists: () => true,
      data: () => ({
        activities: [{ id: 'gym', name: 'Gym', subActivities: [] }],
        schedules: { '2020-01-10': ['gym'] },
        logs: { '2020-01-11': ['gym'], '2020-01-12': ['gym'] }
      })
    });
    renderSchedulePage();
    await act(async () => {});
    await act(async () => { screen.getByRole('button', { name: /Gym/i }).click(); });

    expect(screen.getByTestId('stat-completed')).toHaveTextContent('2');
    expect(screen.getByTestId('stat-rate')).toHaveTextContent('0%');
    expect(screen.getByText('Evaluated to date (0/1)')).toBeInTheDocument();
  });

  it('creates, edits, and clears a recurring schedule pattern and excludes future/skipped days from completion rate', async () => {
    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const pastDate = '2020-01-10';
    const futureDate = '2099-12-20';
    const gymData = {
      activities: [
        {
          id: 'gym',
          name: 'Gym',
          subActivities: [{ id: 'chest', name: 'Chest', color: '#22c55e' }]
        }
      ],
      schedules: {
        [pastDate]: ['gym'],
        [futureDate]: ['gym']
      },
      logs: {
        [pastDate]: ['chest'] // parent gym completed via sub-activity chest
      },
      scheduleSkipped: {},
      schedulePatterns: {}
    };

    vi.spyOn(firestore, 'getDoc').mockResolvedValue({
      exists: () => true,
      data: () => gymData
    });

    renderSchedulePage();
    await act(async () => {});

    await act(async () => {
      screen.getByRole('button', { name: /Gym/i }).click();
    });

    // Parent completion rate counts past completed sub-activity (1/1 = 100%) and ignores future scheduled day
    expect(screen.getByTestId('stat-scheduled')).toHaveTextContent('2');
    expect(screen.getByTestId('stat-completed')).toHaveTextContent('1');
    expect(screen.getByTestId('stat-rate')).toHaveTextContent('100%');

    // Open Schedule Pattern modal
    await act(async () => {
      screen.getByRole('button', { name: /Set Schedule Pattern/i }).click();
    });
    expect(screen.getByRole('dialog', { name: /Schedule Pattern/i })).toBeInTheDocument();

    // Select Every N Days pattern = 2 days in current month
    await act(async () => {
      screen.getByRole('button', { name: 'Every N Days' }).click();
    });
    fireEvent.change(screen.getByLabelText('Repeat every N days'), { target: { value: '15' } });
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: monthStart } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: formatLocalDateStr(new Date(now.getFullYear(), now.getMonth(), 20)) } });

    await act(async () => {
      screen.getByRole('button', { name: 'Apply Pattern' }).click();
    });

    expect(screen.queryByRole('dialog', { name: /Schedule Pattern/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Edit Schedule Pattern/i })).toBeInTheDocument();

    // Clear pattern
    await act(async () => {
      screen.getByRole('button', { name: /Edit Schedule Pattern/i }).click();
    });
    await act(async () => {
      screen.getByRole('button', { name: 'Clear Pattern' }).click();
    });
    expect(screen.getByRole('button', { name: /Set Schedule Pattern/i })).toBeInTheDocument();
  });

  it('supports Update Status modal for Planned/Completed/Skipped/Clear and shows role=alert on write failure', async () => {
    vi.spyOn(firestore, 'getDoc').mockResolvedValue({
      exists: () => true,
      data: () => ({
        activities: [{ id: 'run', name: 'Running', subActivities: [] }],
        schedules: {},
        logs: {}
      })
    });

    renderSchedulePage();
    await act(async () => {});

    await act(async () => {
      screen.getByRole('button', { name: /Running/i }).click();
    });

    // Switch to Update Status mode
    await act(async () => {
      screen.getByRole('button', { name: 'Update Status' }).click();
    });

    const day10 = screen.getByText('10').closest('.calendar-day');
    await act(async () => {
      day10.click();
    });

    expect(screen.getByRole('dialog', { name: /Date Actions/i })).toBeInTheDocument();

    await act(async () => {
      screen.getByRole('button', { name: /Mark Skipped/i }).click();
    });

    expect(screen.queryByRole('dialog', { name: /Date Actions/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('stat-skipped')).toHaveTextContent('1');

    // Simulate Firestore failure and verify accessible role="alert" banner
    vi.spyOn(firestore, 'setDoc').mockRejectedValueOnce(new Error('Network error'));
    await act(async () => {
      screen.getByRole('button', { name: 'Quick Toggle' }).click();
    });
    const day12 = screen.getByText('12').closest('.calendar-day');
    await act(async () => {
      day12.click();
    });
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it.each([
    ['pattern', /Pattern/, /Schedule Pattern/],
    ['date status', /^\d{4}-\d{2}-10,/, /Date Actions/]
  ])('keeps focus inside the %s dialog, closes it on Escape and gives focus back', async (_name, openerName, dialogName) => {
    vi.spyOn(firestore, 'getDoc').mockResolvedValue({
      exists: () => true,
      data: () => ({ activities: [{ id: 'gym', name: 'Gym', subActivities: [] }] })
    });
    renderSchedulePage();
    await act(async () => {});
    await act(async () => { screen.getByRole('button', { name: /Gym/i }).click(); });
    await act(async () => { screen.getByRole('button', { name: 'Update Status' }).click(); });
    const opener = screen.getByRole('button', { name: openerName });
    opener.focus();
    await act(async () => { opener.click(); });

    const dialog = screen.getByRole('dialog', { name: dialogName });
    const close = screen.getByRole('button', { name: 'Close dialog' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(document.activeElement, { key: 'Tab', shiftKey: true });
    expect(dialog).toContainElement(document.activeElement);
    expect(close).not.toHaveFocus();
    fireEvent.keyDown(document.activeElement, { key: 'Tab' });
    expect(close).toHaveFocus();

    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  describe('without an end date', () => {
    const today = formatLocalDateStr();
    async function openGym(data = {}, state) {
      vi.spyOn(firestore, 'getDoc').mockResolvedValue({
        exists: () => true,
        data: () => ({ activities: [{ id: 'gym', name: 'Gym', subActivities: [] }], ...data })
      });
      renderSchedulePage(state);
      await act(async () => {});
      if (!state) await act(async () => { screen.getByRole('button', { name: /^\W*Gym$/ }).click(); });
    }

    it('saves a schedule that goes on, without asking for an end date', async () => {
      await openGym();
      fireEvent.click(screen.getByRole('button', { name: /Pattern/ }));
      fireEvent.change(screen.getByLabelText('End date'), { target: { value: '' } });
      expect(screen.getByRole('button', { name: 'Apply Pattern' })).toBeDisabled();

      fireEvent.click(screen.getByLabelText('No end date'));
      expect(screen.queryByLabelText('End date')).not.toBeInTheDocument();
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Apply Pattern' })); });

      expect(screen.getByText(new RegExp(`from ${today}, no end date`))).toBeInTheDocument();
      const [, written] = firestore.setDoc.mock.calls.find(([, d]) => d.schedulePatterns);
      expect(written.schedulePatterns.gym).toMatchObject({ ongoing: true, endDate: addDays(today, 60) });
    });

    it('asks for a later start when a new one would start too long ago', async () => {
      await openGym();
      fireEvent.click(screen.getByRole('button', { name: /Pattern/ }));
      fireEvent.click(screen.getByLabelText('No end date'));
      fireEvent.change(screen.getByLabelText('Start date'), { target: { value: addDays(today, -672) } });
      expect(screen.getByText(`Choose a start date on or after ${addDays(today, -671)}.`)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Apply Pattern' })).toBeDisabled();

      fireEvent.change(screen.getByLabelText('Start date'), { target: { value: addDays(today, -671) } });
      expect(screen.getByRole('button', { name: 'Apply Pattern' })).toBeEnabled();
    });

    it('says which schedule ends within a week and opens it', async () => {
      const soon = { type: 'weekly', weekdays: [1], startDate: '2020-01-01', endDate: addDays(today, 3) };
      await openGym({ schedulePatterns: { gym: soon } }, {});
      expect(screen.getByText('Select an activity above to view or set its schedule')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Gym: schedule ends on/ }));
      expect(screen.getByText('Saved Pattern')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Pattern/ }));
      expect(screen.getByLabelText('No end date')).not.toBeChecked();
    });

    it('opens for the habit another page asked for', async () => {
      await openGym({}, { activityId: 'gym', subActivityId: null });
      expect(screen.getByTestId('stat-scheduled')).toBeInTheDocument();
    });
  });
});
