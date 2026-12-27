import { render, screen, act, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';
import { AuthProvider } from '../../src/context/AuthContext';
import { ActivityProvider } from '../../src/context/ActivityContext';
import { ScheduleProvider } from '../../src/context/ScheduleContext';
import History from '../../src/pages/History';
import { addDays, formatLocalDateStr } from '../../src/utils/date';

const TODAY = formatLocalDateStr();
const day = (n) => addDays(TODAY, n);
const activities = [
  { id: 'gym', name: 'Gym', subActivities: [{ id: 'legs', name: 'Legs' }] },
  { id: 'read', name: 'Read', subActivities: [] }
];

async function open(data) {
  firestore.getDoc.mockImplementation(async () => {
    if (data instanceof Error) throw data;
    return { exists: () => true, data: () => ({ agreed_to_terms: true, ...data }) };
  });
  render(
    <MemoryRouter>
      <AuthProvider><ActivityProvider><ScheduleProvider><History /></ScheduleProvider></ActivityProvider></AuthProvider>
    </MemoryRouter>
  );
  await act(async () => {});
}

describe('Streaks and History page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    firestore.getDoc.mockImplementation(async () => ({ exists: () => false, data: () => ({ agreed_to_terms: true }) }));
    vi.restoreAllMocks();
  });

  it('shows the numbers of the chosen habit', async () => {
    await open({
      activities,
      schedules: { [day(-4)]: ['read'], [day(-2)]: ['read'], [day(1)]: ['read'] },
      logs: { [day(-4)]: ['read'], [day(-2)]: ['read'], [day(-1)]: ['legs'], [TODAY]: ['legs'] }
    });
    const value = (id) => screen.getByTestId(id).textContent;

    expect(screen.getByRole('heading', { level: 2, name: 'Gym' })).toBeInTheDocument();
    expect(['current-streak', 'best-streak', 'rate', 'total'].map(value)).toEqual(['2 days', '2 days', '100%', '2 days']);

    fireEvent.click(screen.getByRole('button', { name: /^Read/ }));
    expect(screen.getByRole('heading', { level: 2, name: 'Read' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Read/ })).toHaveAttribute('aria-pressed', 'true');
    expect(value('current-streak')).toBe('2 days');
    expect(screen.getByRole('button', { name: /^Gym — Legs/ })).toBeInTheDocument();
  });

  it('gives each day a text label, and reads days out with the arrow keys', async () => {
    await open({
      activities: [activities[1]],
      schedules: { [day(-3)]: ['read'], [day(-2)]: ['read'], [day(-1)]: ['read'], [TODAY]: ['read'] },
      logs: { [day(-1)]: ['read'] },
      scheduleSkipped: { [day(-2)]: ['read'] }
    });
    const cell = (n) => document.querySelector(`[data-day="${day(n)}"]`);

    expect(cell(-1)).toHaveTextContent(/\d{4}: Done$/);
    expect(cell(-2)).toHaveTextContent(/^–.*: Skipped$/);
    expect(cell(-3)).toHaveTextContent(/^×.*: Missed$/);
    expect(cell(-40)).toHaveTextContent(/: Nothing logged$/);
    const days = [...document.querySelectorAll('[data-day]')];
    expect(days.length).toBeGreaterThan(364);
    expect(days.every(el => el.title && el.textContent.includes(el.title))).toBe(true);

    const readout = document.querySelector('.heatmap-readout');
    expect(readout).toHaveTextContent(/Scheduled$/);
    const year = screen.getByRole('group', { name: /Past year of Read/ });
    fireEvent.keyDown(year, { key: 'ArrowRight' });
    expect(readout).toHaveTextContent(/Scheduled$/);
    fireEvent.keyDown(year, { key: 'ArrowUp' });
    expect(readout).toHaveTextContent(/Done$/);
    fireEvent.click(cell(-3));
    expect(readout).toHaveTextContent(/Missed$/);
  });

  it('keeps the history of an archived habit, last and without a current streak', async () => {
    await open({
      activities: [{ ...activities[1], archivedAt: Date.now() }, activities[0]],
      logs: { [day(-3)]: ['read'], [day(-2)]: ['read'] }
    });
    const habits = within(screen.getByRole('list', { name: 'Habits' })).getAllByRole('button');
    expect(habits.map(b => b.textContent)).toEqual(['Gym0 days', 'Gym — Legs0 days', 'ReadArchived']);

    fireEvent.click(habits[2]);
    expect(screen.getByTestId('best-streak')).toHaveTextContent('2 days');
    expect(screen.getByTestId('total')).toHaveTextContent('2 days');
    expect(screen.queryByTestId('current-streak')).not.toBeInTheDocument();
    expect(document.querySelector(`[data-day="${day(-3)}"]`)).toHaveTextContent(/Done$/);
  });

  it('offers an action when there are no habits or no logs', async () => {
    await open({ activities: [] });
    expect(screen.getByRole('link', { name: 'Add an activity' })).toHaveAttribute('href', '/activities');
  });

  it('offers to log a habit when nothing is logged', async () => {
    await open({ activities, schedules: { [day(-1)]: ['gym'] } });
    expect(screen.getByRole('link', { name: 'Log a habit' })).toHaveAttribute('href', '/');
  });

  it('says so when the data cannot be read, and does not look empty', async () => {
    await open(new Error('unavailable'));
    expect(within(screen.getByRole('alert')).getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    expect(screen.queryByText(/Add a habit/)).not.toBeInTheDocument();
  });
});
