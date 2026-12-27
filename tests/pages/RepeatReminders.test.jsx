import { useEffect } from 'react';
import { render, screen, act, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';
import { AuthProvider } from '../../src/context/AuthContext';
import { ReminderProvider, useReminders } from '../../src/context/ReminderContext';
import RemindersCard from '../../src/components/dashboard/RemindersCard';
import { useNow } from '../../src/hooks/useNow';
import Reminders from '../../src/pages/Reminders';

const once = { id: 'r1', text: 'Pay rent', date: '2026-06-15', time: '09:00', completed: false, createdAt: 1 };
const monthly = { ...once, id: 'r2', text: 'Send report', date: '2026-02-28', repeat: { type: 'monthly', monthDay: 31 } };
let saved;
let store;

function Card() {
  const reminders = useReminders();
  const now = useNow();
  useEffect(() => { store = reminders; }, [reminders]);
  return <div data-testid="card"><RemindersCard reminders={reminders.reminders} loading={false} now={now} expanded={false} /></div>;
}
async function open(reminders) {
  firestore.getDoc.mockImplementation(async () => ({ exists: () => true, data: () => ({ agreed_to_terms: true, reminders }) }));
  render(<MemoryRouter><AuthProvider><ReminderProvider><Reminders /><Card /></ReminderProvider></AuthProvider></MemoryRouter>);
  await act(async () => {});
}
const press = (name, scope = screen) => act(async () => { fireEvent.click(scope.getByRole('button', { name })); });
const card = () => within(screen.getByTestId('card'));
const done = () => screen.queryByRole('region', { name: /^Done/ });

describe('completing and repeating reminders', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 5, 10, 12) });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    saved = null;
    firestore.setDoc.mockImplementation(async (_ref, data) => { if (data.reminders) saved = structuredClone(data.reminders); });
  });
  afterEach(() => {
    vi.useRealTimers();
    firestore.getDoc.mockImplementation(async () => ({ exists: () => false, data: () => ({ agreed_to_terms: true }) }));
    firestore.setDoc.mockImplementation(() => Promise.resolve());
    vi.restoreAllMocks();
  });

  it('marks a one-off done and undone, in its own section and off the dashboard', async () => {
    await open([once]);
    expect(card().getByText('Pay rent')).toBeInTheDocument();

    await press('Mark done: Pay rent');
    expect(saved).toEqual([{ ...once, completed: true }]);
    expect(within(done()).getByText('Pay rent')).toBeInTheDocument();
    expect(document.querySelector('#reminder-list')).toHaveTextContent('No open reminders.');
    expect(card().queryByText('Pay rent')).not.toBeInTheDocument();

    await press('Mark not done: Pay rent');
    expect(saved).toEqual([once]);
    expect(done()).not.toBeInTheDocument();
    expect(card().getByText('Pay rent')).toBeInTheDocument();
  });

  it('moves a repeating one to its next time, once for several missed ones', async () => {
    await open([monthly]);
    await press('Mark done: Send report');
    expect(saved).toEqual([{ ...monthly, date: '2026-06-30' }]);
    expect(screen.getByRole('status')).toHaveTextContent(/"Send report" is done\. Next: .*2026/);
    expect(done()).not.toBeInTheDocument();
  });

  it('does not take the next occurrence along on a double click', async () => {
    await open([{ ...monthly, repeat: { type: 'daily' } }]);
    const shown = store.reminders[0];
    await act(async () => { await Promise.all([store.completeReminder(shown), store.completeReminder(shown)]); });
    expect(saved[0].date).toBe('2026-06-11');
  });

  it('adds, changes and removes a repeat', async () => {
    await open([]);
    await press(/Add New Reminder/);
    fireEvent.change(screen.getByLabelText('Reminder details'), { target: { value: 'Backup' } });
    fireEvent.change(screen.getByLabelText('Date:'), { target: { value: '2026-07-31' } });
    fireEvent.change(screen.getByLabelText('Repeat:'), { target: { value: 'monthly' } });
    await press('Add Reminder');
    expect(saved[0]).toMatchObject({ date: '2026-07-31', repeat: { type: 'monthly', monthDay: 31 } });
    expect(document.querySelector('#reminder-list')).toHaveTextContent('Every month');

    await press('Edit reminder');
    expect(screen.getByLabelText('Repeat:')).toHaveValue('monthly');
    fireEvent.change(screen.getByLabelText('Repeat:'), { target: { value: 'weekly' } });
    await press('Save Changes');
    expect(saved[0].repeat).toEqual({ type: 'weekly' });

    await press('Edit reminder');
    fireEvent.change(screen.getByLabelText('Repeat:'), { target: { value: '' } });
    await press('Save Changes');
    expect(saved[0]).not.toHaveProperty('repeat');
  });

  it('keeps the 31st when only the text is edited, and follows a new date', async () => {
    await open([monthly]);
    await press('Edit reminder');
    fireEvent.change(screen.getByLabelText('Reminder details'), { target: { value: 'Send it' } });
    await press('Save Changes');
    expect(saved[0]).toMatchObject({ text: 'Send it', date: '2026-02-28', repeat: { type: 'monthly', monthDay: 31 } });

    await press('Edit reminder');
    fireEvent.change(screen.getByLabelText('Date:'), { target: { value: '2026-07-05' } });
    await press('Save Changes');
    expect(saved[0].repeat).toEqual({ type: 'monthly', monthDay: 5 });
  });

  it('opens a done reminder again when it gets a new time', async () => {
    await open([{ ...once, completed: true }]);
    await press('Edit reminder');
    fireEvent.change(screen.getByLabelText('Reminder details'), { target: { value: 'Rent' } });
    await press('Save Changes');
    expect(saved[0]).toMatchObject({ text: 'Rent', completed: true });

    await press('Edit reminder');
    fireEvent.change(screen.getByLabelText('Date:'), { target: { value: '2026-07-01' } });
    await press('Save Changes');
    expect(saved[0]).toMatchObject({ date: '2026-07-01', completed: false });
  });

  it('treats stored reminders without the field as one-offs', async () => {
    await open([{ id: 'old', text: 'Old', date: '2026-06-01', time: '08:00' }]);
    await press('Mark done: Old');
    expect(saved).toEqual([{ id: 'old', text: 'Old', date: '2026-06-01', time: '08:00', completed: true }]);
  });

  it('saves a coming reminder as a calendar file, and says that changes do not follow', async () => {
    const files = [];
    URL.createObjectURL = vi.fn((blob) => { files.push(blob); return 'blob:x'; });
    URL.revokeObjectURL = vi.fn();
    const names = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() { names.push(this.download); });
    await open([once, { ...once, id: 'past', text: 'Past', date: '2026-06-01' }]);

    // Not for the past one
    expect(screen.getAllByRole('button', { name: 'Add to calendar' })).toHaveLength(1);
    await press('Add to calendar');
    expect(names).toEqual(['bithab-reminder-2026-06-15.ics']);
    expect(files[0].type).toMatch(/^text\/calendar/);
    expect(await files[0].text()).toContain('SUMMARY:Pay rent');
    expect(screen.getByRole('status')).toHaveTextContent('Later changes in BitHab do not reach your calendar.');
    expect(saved).toBeNull();
  });

  it('goes back and says so when it cannot be saved', async () => {
    await open([once]);
    firestore.setDoc.mockRejectedValue(new Error('unavailable'));
    await press('Mark done: Pay rent');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not update the reminder. Please try again.');
    expect(done()).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
