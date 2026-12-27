import { render, screen, act, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Link } from 'react-router-dom';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';
import { AuthProvider } from '../../src/context/AuthContext';
import { ActivityProvider } from '../../src/context/ActivityContext';
import { GoalProvider } from '../../src/context/GoalContext';
import { NoteProvider } from '../../src/context/NoteContext';
import { ReminderProvider } from '../../src/context/ReminderContext';
import { ScheduleProvider } from '../../src/context/ScheduleContext';
import Activities from '../../src/pages/Activities';
import Dashboard from '../../src/pages/Dashboard';
import ScheduleActivities from '../../src/pages/ScheduleActivities';
import { addDays, formatLocalDateStr } from '../../src/utils/date';
import { withoutPlans } from '../../src/utils/schedule';

const TODAY = formatLocalDateStr();
const day = (n) => addDays(TODAY, n);
const gym = { id: 'gym', name: 'Gym', createdAt: 1, subActivities: [{ id: 'legs', name: 'Legs' }] };
const read = { id: 'read', name: 'Read', createdAt: 1, subActivities: [] };
const pattern = { type: 'interval', everyDays: 1, startDate: day(-2), endDate: day(9), ongoing: false };
const plans = () => ({
  schedules: { [day(-1)]: ['gym'], [TODAY]: ['gym', 'read'], [day(1)]: ['gym', 'legs', 'read'], [day(2)]: ['gym'], [day(3)]: ['legs'] },
  logs: { [day(-2)]: ['gym'], [day(2)]: ['legs'] },
  patterns: { gym: pattern, legs: pattern, read: pattern }
});
let stored;

async function open(path = '/activities') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider><ActivityProvider><GoalProvider><NoteProvider><ReminderProvider><ScheduleProvider>
        <Link to="/">Home</Link><Link to="/activities">Habits</Link>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/activities" element={<Activities />} />
          <Route path="/schedule-activities" element={<ScheduleActivities />} />
        </Routes>
      </ScheduleProvider></ReminderProvider></NoteProvider></GoalProvider></ActivityProvider></AuthProvider>
    </MemoryRouter>
  );
  await act(async () => {});
}

const row = (name) => screen.getByText(name, { selector: '.activity-name' }).closest('li');
const archived = () => screen.getByRole('region', { name: /^Archived/ });
const press = (name, scope = screen) => act(async () => { fireEvent.click(scope.getByRole('button', { name })); });
async function archiveGym() {
  await press('Archive activity', within(row('Gym')));
  await press('Archive', within(screen.getByRole('dialog')));
}

describe('archiving a habit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { patterns, ...rest } = plans();
    stored = { agreed_to_terms: true, activities: structuredClone([gym, read]), ...rest, schedulePatterns: patterns };
    firestore.getDoc.mockImplementation(async () => ({ exists: () => true, data: () => structuredClone(stored) }));
    firestore.onSnapshot.mockImplementation(() => () => {});
    // Keeps what was written, field by field, as Firestore would
    firestore.setDoc.mockImplementation(async (_ref, data) => { Object.assign(stored, structuredClone(data)); });
  });
  afterEach(() => {
    firestore.getDoc.mockImplementation(async () => ({ exists: () => false, data: () => ({ agreed_to_terms: true }) }));
    firestore.setDoc.mockImplementation(() => Promise.resolve());
    vi.restoreAllMocks();
  });

  it('removes coming days that are not logged and the patterns, and nothing else', () => {
    const before = { ...plans(), skipped: { [day(-1)]: ['gym'], [day(1)]: ['gym', 'read'] } };
    const after = withoutPlans(gym, before);

    expect(Object.fromEntries(Object.entries(after.schedules).filter(([, ids]) => ids.length))).toEqual({
      [day(-1)]: ['gym'], [TODAY]: ['read'], [day(1)]: ['read'],
      // Done already, through a sub-activity
      [day(2)]: ['gym']
    });
    expect(after.skipped[day(-1)]).toEqual(['gym']);
    expect(after.skipped[day(1)]).toEqual(['read']);
    expect(Object.keys(after.patterns)).toEqual(['read']);
    expect(before).toEqual({ ...plans(), skipped: { [day(-1)]: ['gym'], [day(1)]: ['gym', 'read'] } });
    expect(withoutPlans(gym, { ...after, logs: before.logs })).toBeNull();
  });

  it('warns first, and keeps every log', async () => {
    await open();
    await press('Archive activity', within(row('Gym')));
    expect(screen.getByRole('dialog')).toHaveTextContent(/logs and history stay.*every coming day that is not logged, is removed for good/);
    expect(firestore.setDoc).not.toHaveBeenCalled();
    await press('Archive', within(screen.getByRole('dialog')));

    expect(stored.activities[0]).toEqual({ ...gym, archivedAt: expect.any(Number) });
    expect(stored.activities[1]).toEqual(read);
    expect(stored.logs).toEqual(plans().logs);
    expect(stored.schedules[TODAY]).toEqual(['read']);
    expect(Object.keys(stored.schedulePatterns)).toEqual(['read']);
    expect(within(archived()).getByText('Gym')).toBeInTheDocument();
    expect(within(archived()).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('changes nothing when the warning is cancelled', async () => {
    await open();
    await press('Archive activity', within(row('Gym')));
    await press('Cancel', within(screen.getByRole('dialog')));
    expect(firestore.setDoc).not.toHaveBeenCalled();
    expect(row('Gym')).toBeInTheDocument();
  });

  it('hides it from daily logging and scheduling, and keeps its past dots', async () => {
    stored.activities[0].archivedAt = 5;
    stored.schedules = {};
    stored.schedulePatterns = {};
    stored.logs = { [day(0)]: ['legs'] };
    await open('/');
    const card = document.querySelector('.activities-component');
    expect(within(card).getByText('Read')).toBeInTheDocument();
    expect(within(card).queryByText('Gym')).not.toBeInTheDocument();
    expect(document.querySelectorAll('.calendar-dots')).toHaveLength(1);
  });

  it('is not offered on the schedule page, also when a link asks for it', async () => {
    stored.activities[0].archivedAt = 5;
    await open({ pathname: '/schedule-activities', state: { activityId: 'gym' } });
    expect(screen.getByRole('button', { name: /Read/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gym/ })).not.toBeInTheDocument();
    expect(screen.getByText('Select an activity above to view or set its schedule')).toBeInTheDocument();
  });

  it('restores it without its old schedule, and says so', async () => {
    await open();
    await archiveGym();
    await press('Restore Gym');

    expect(stored.activities[0]).toEqual(gym);
    expect(row('Gym')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^Archived/ })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('"Gym" is back, without its old schedule.');
    expect(Object.keys(stored.schedulePatterns)).toEqual(['read']);
    expect(stored.logs).toEqual(plans().logs);
  });

  it('deletes an archived habit with its logs', async () => {
    await open();
    await archiveGym();
    await press('Delete Gym');
    await press('Yes', within(screen.getByRole('dialog')));
    expect(stored.activities).toEqual([read]);
    expect(JSON.stringify(stored.logs)).not.toMatch(/gym|legs/);
  });

  it('says when the schedule could not be removed, and does it on a second try', async () => {
    const save = firestore.setDoc.getMockImplementation();
    firestore.setDoc.mockImplementation(async (ref, data) => {
      if (data.schedulePatterns) throw new Error('unavailable');
      return save(ref, data);
    });
    await open();
    await archiveGym();

    expect(screen.getByText('Could not remove the schedule of "Gym". Try again below.')).toBeInTheDocument();
    expect(stored.activities[0].archivedAt).toEqual(expect.any(Number));
    expect(stored.schedulePatterns.gym).toBeDefined();

    // It cannot come back with its old schedule meanwhile
    await press('Restore Gym');
    expect(stored.activities[0].archivedAt).toEqual(expect.any(Number));

    firestore.setDoc.mockImplementation(save);
    await press('Remove schedule', within(archived()));
    await waitFor(() => expect(within(archived()).queryByRole('alert')).not.toBeInTheDocument());
    expect(Object.keys(stored.schedulePatterns)).toEqual(['read']);
    expect(screen.queryByText(/Could not remove the schedule/)).not.toBeInTheDocument();
  });

  it('stays active, with its schedule, when the first save fails', async () => {
    firestore.setDoc.mockRejectedValue(new Error('unavailable'));
    await open();
    await archiveGym();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not archive the activity.');
    expect(row('Gym')).toBeInTheDocument();
    expect(firestore.setDoc).toHaveBeenCalledTimes(1);
    expect(stored.schedulePatterns.gym).toBeDefined();
  });
});
