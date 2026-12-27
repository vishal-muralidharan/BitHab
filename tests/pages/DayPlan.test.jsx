import { render, screen, act, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';
import { AuthProvider } from '../../src/context/AuthContext';
import { ActivityProvider } from '../../src/context/ActivityContext';
import { GoalProvider } from '../../src/context/GoalContext';
import { NoteProvider } from '../../src/context/NoteContext';
import { ReminderProvider } from '../../src/context/ReminderContext';
import { ScheduleProvider } from '../../src/context/ScheduleContext';
import Dashboard from '../../src/pages/Dashboard';
import { formatLocalDateStr } from '../../src/utils/date';

// The 15th, so that the days around it are in the same month on screen
const TODAY = '2026-06-15';
const activities = [
  { id: 'walk', name: 'Walk', subActivities: [] },
  { id: 'gym', name: 'Gym', subActivities: [{ id: 'arms', name: 'Arms', color: '#22c55e' }, { id: 'legs', name: 'Legs', color: '#22c55e' }] },
  { id: 'read', name: 'Read', subActivities: [] },
  { id: 'cook', name: 'Cook', subActivities: [] }
];
let saved;

async function open(data) {
  firestore.getDoc.mockImplementation(async () => ({ exists: () => true, data: () => ({ agreed_to_terms: true, activities, ...data }) }));
  render(
    <MemoryRouter>
      <AuthProvider><ActivityProvider><GoalProvider><NoteProvider><ReminderProvider><ScheduleProvider>
        <Dashboard />
      </ScheduleProvider></ReminderProvider></NoteProvider></GoalProvider></ActivityProvider></AuthProvider>
    </MemoryRouter>
  );
  await act(async () => {});
}
const card = () => within(document.querySelector('.activities-component'));
const summary = () => document.querySelector('.plan-summary').textContent;
const press = (name) => act(async () => {
  const button = card().getByRole('button', { name });
  // As a real click does: a press outside the logging area would close the day
  fireEvent.mouseDown(button);
  fireEvent.click(button);
});
const pills = () => [...document.querySelectorAll('.activities-component .pill')].map(p => p.dataset.id);
const calendarDay = (dateStr) => screen.getByRole('button', {
  name: new Date(`${dateStr}T12:00`).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
});
const dots = (dateStr) => calendarDay(dateStr).querySelectorAll('.calendar-dot').length;

describe("the day's plan on the dashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 5, 15, 10) });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    saved = null;
    firestore.setDoc.mockImplementation(async (_ref, data) => { if (data.schedules) saved = structuredClone(data); });
  });
  afterEach(() => {
    vi.useRealTimers();
    firestore.getDoc.mockImplementation(async () => ({ exists: () => false, data: () => ({ agreed_to_terms: true }) }));
    firestore.setDoc.mockImplementation(() => Promise.resolve());
    vi.restoreAllMocks();
  });

  it('puts what is due first, also inside an activity', async () => {
    expect(formatLocalDateStr()).toBe(TODAY);
    await open({ schedules: { [TODAY]: ['read', 'legs'] } });
    expect(pills()).toEqual(['legs', 'arms', 'read', 'walk', 'cook']);
    expect(card().getByRole('heading', { name: 'Not due' })).toBeInTheDocument();
  });

  it('counts due habits, without skipped ones and without extra ones', async () => {
    await open({
      schedules: { [TODAY]: ['read', 'legs', 'gym', 'cook'] },
      scheduleSkipped: { [TODAY]: ['cook'] },
      logs: { [TODAY]: ['walk', 'legs'] }
    });
    // Legs is done, and Gym with it. Read is open
    expect(summary()).toBe('2 of 3 done');
    await press('Read');
    expect(summary()).toBe('All done: 3 of 3');
  });

  it('skips a habit and takes that back, with the dots of the calendar', async () => {
    await open({ schedules: { [TODAY]: ['read', 'cook'] } });
    expect([summary(), dots(TODAY)]).toEqual(['0 of 2 done', 2]);

    await press('Skip Read');
    expect([summary(), dots(TODAY)]).toEqual(['0 of 1 done', 1]);
    expect(card().getByRole('button', { name: 'Read (skipped)' })).toHaveAttribute('aria-pressed', 'false');
    expect(saved.scheduleSkipped).toEqual({ [TODAY]: ['read'] });
    expect(saved.schedules[TODAY]).toEqual(['read', 'cook']);

    await press('Undo skipping Read');
    expect([summary(), dots(TODAY)]).toEqual(['0 of 2 done', 2]);
    expect(saved.scheduleSkipped).toEqual({});
  });

  it('clears the skip when a skipped habit is done after all', async () => {
    await open({ schedules: { [TODAY]: ['read', 'gym'] }, scheduleSkipped: { [TODAY]: ['read', 'gym'] } });
    expect(summary()).toBe('Everything due is skipped');
    await press('Read (skipped)');
    expect(saved.scheduleSkipped).toEqual({ [TODAY]: ['gym'] });
    expect(card().queryByRole('button', { name: /Read$/ })).toHaveAttribute('aria-pressed', 'true');

    // Through a sub-activity
    await press('Arms');
    expect(saved.scheduleSkipped).toEqual({});
    expect(summary()).toBe('All done: 2 of 2');
  });

  it('says when nothing is due, and still logs any habit', async () => {
    await open({});
    expect(summary()).toBe('Nothing due');
    expect(card().queryByRole('button', { name: /Skip/ })).not.toBeInTheDocument();
    expect(card().queryByText('Not due')).not.toBeInTheDocument();
    await press('Walk');
    expect(saved.logs).toEqual({ [TODAY]: ['walk'] });
    expect(summary()).toBe('Nothing due');
  });

  it.each([['past', '2026-06-10'], ['coming', '2026-06-20']])('works on a %s day', async (_name, dateStr) => {
    await open({ schedules: { [dateStr]: ['read', 'cook'] } });
    await act(async () => { fireEvent.click(calendarDay(dateStr)); });
    expect(summary()).toBe('0 of 2 done');
    await press('Skip Read');
    await press('Cook');
    expect(summary()).toBe('All done: 1 of 1');
    expect(saved.logs).toEqual({ [dateStr]: ['cook'] });
    expect(saved.scheduleSkipped).toEqual({ [dateStr]: ['read'] });
  });

  it('shows the day as it was when a skip cannot be saved', async () => {
    await open({ schedules: { [TODAY]: ['read'] } });
    firestore.setDoc.mockRejectedValue(new Error('unavailable'));
    await press('Skip Read');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not update the activity. Please try again.');
    expect(summary()).toBe('0 of 1 done');
  });
});
