import { render, screen, act, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';
import * as firebaseAuth from '../../src/api/auth';
import { AuthProvider } from '../../src/context/AuthContext';
import { ReminderProvider } from '../../src/context/ReminderContext';
import ReminderAlerts from '../../src/components/schedule/ReminderAlerts';
import AlertSettings from '../../src/components/schedule/AlertSettings';
import { ALERTS_STORAGE_KEY, claimAlerts, clearReminderAlerts } from '../../src/utils/reminderAlerts';

const NOW = new Date(2026, 5, 10, 12, 0, 30);
const MINUTE = 60000;
const at = (minutesAgo) => {
  const d = new Date(NOW - minutesAgo * MINUTE);
  const two = (n) => String(n).padStart(2, '0');
  return { date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, time: `${two(d.getHours())}:${two(d.getMinutes())}` };
};
const reminder = (id, minutesAgo, more) => ({ id, text: `Text ${id}`, ...at(minutesAgo), completed: false, createdAt: 1, ...more });
const stored = () => JSON.parse(localStorage.getItem(ALERTS_STORAGE_KEY));
const press = (name) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
const alertTexts = () => screen.queryAllByRole('alert').map(a => a.querySelector('strong').textContent);

let data;
let view;
let hidden;
let hasFocus;
async function open(reminders) {
  if (reminders) data = reminders;
  view = render(<MemoryRouter><AuthProvider><ReminderProvider><ReminderAlerts /></ReminderProvider></AuthProvider></MemoryRouter>);
  await act(async () => {});
}
async function reload() {
  view.unmount();
  await open();
}
const pass = (minutes) => act(async () => { await vi.advanceTimersByTimeAsync(minutes * MINUTE); });

function stubNotification(permission, Impl) {
  const made = [];
  const Fake = Impl || function Fake(title, options) {
    const notification = { title, ...options, close: vi.fn() };
    made.push(notification);
    return notification;
  };
  Fake.permission = permission;
  Fake.requestPermission = vi.fn(async () => Fake.permission);
  vi.stubGlobal('Notification', Fake);
  return { made, Fake };
}

describe('reminder alerts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ now: NOW });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    clearReminderAlerts();
    hidden = false;
    hasFocus = true;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    vi.spyOn(document, 'hasFocus').mockImplementation(() => hasFocus);
    firestore.getDoc.mockImplementation(async () => ({ exists: () => true, data: () => ({ agreed_to_terms: true, reminders: structuredClone(data) }) }));
    firestore.onSnapshot.mockImplementation(() => () => {});
    firestore.setDoc.mockImplementation(async (_ref, written) => { if (written.reminders) data = structuredClone(written.reminders); });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    firestore.getDoc.mockImplementation(async () => ({ exists: () => false, data: () => ({ agreed_to_terms: true }) }));
    firestore.setDoc.mockImplementation(() => Promise.resolve());
  });

  it('alerts when a reminder becomes due, and not before', async () => {
    await open([reminder('a', -1)]);
    expect(alertTexts()).toEqual([]);
    await pass(1);
    expect(alertTexts()).toEqual(['Text a']);
    expect(document.activeElement).toBe(document.body);
  });

  it('does not repeat an alert after a reload', async () => {
    await open([reminder('a', 0)]);
    expect(alertTexts()).toEqual(['Text a']);
    await reload();
    await pass(5);
    expect(alertTexts()).toEqual([]);
  });

  it('keeps its records while the page is still finding out who is signed in', async () => {
    await open([reminder('a', 0)]);
    const before = localStorage.getItem(ALERTS_STORAGE_KEY);
    view.unmount();
    firebaseAuth.onAuthStateChanged.mockImplementationOnce(() => () => {});
    await open();
    expect(localStorage.getItem(ALERTS_STORAGE_KEY)).toBe(before);
  });

  it('alerts in one of two tabs only', async () => {
    data = [reminder('a', 0)];
    const tab = <MemoryRouter><AuthProvider><ReminderProvider><ReminderAlerts /></ReminderProvider></AuthProvider></MemoryRouter>;
    render(tab);
    render(tab);
    await act(async () => {});
    await pass(1);
    expect(alertTexts()).toEqual(['Text a']);
  });

  it('shows what was missed in the last 24 hours as one summary', async () => {
    await open([
      reminder('old', 24 * 60 + 1), reminder('edge', 24 * 60 - 1), reminder('b', 600), reminder('c', 500), reminder('d', 5),
      reminder('done', 60, { completed: true })
    ]);
    expect(alertTexts()).toEqual(['You missed 4 reminders']);
    expect(screen.getByRole('alert')).toHaveTextContent('Text edgeText bText cand 1 more');
    expect(screen.getByRole('link', { name: 'See reminders' })).toHaveAttribute('href', '/reminders');
    await press('Dismiss');
    expect(alertTexts()).toEqual([]);
    await reload();
    expect(alertTexts()).toEqual([]);
  });

  it('shows several that are due together one after the other', async () => {
    await open([reminder('a', 0), reminder('b', 0), reminder('c', 0)]);
    expect(alertTexts()).toEqual(['Text a']);
    expect(screen.getByRole('alert')).toHaveTextContent('2 more');
    await press('Dismiss');
    expect(alertTexts()).toEqual(['Text b']);
  });

  it('completes the reminder with Done, and shows it again when that fails', async () => {
    await open([reminder('a', 0, { repeat: { type: 'daily' } })]);
    firestore.setDoc.mockRejectedValueOnce(new Error('unavailable'));
    await press('Done');
    expect(alertTexts()).toEqual(['Text a']);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not update the reminder. Please try again.');

    await press('Done');
    expect(alertTexts()).toEqual([]);
    expect(data[0].date).toBe('2026-06-11');
  });

  it('snoozes for 10 minutes, also over a reload, and leaves the reminder as it is', async () => {
    const daily = reminder('a', 0, { repeat: { type: 'daily' } });
    await open([daily]);
    await press('Snooze 10 min');
    expect(alertTexts()).toEqual([]);
    await pass(5);
    await reload();
    expect(alertTexts()).toEqual([]);
    await pass(6);
    expect(alertTexts()).toEqual(['Text a']);
    expect(data).toEqual([daily]);
    expect(firestore.setDoc).not.toHaveBeenCalled();
  });

  it('leaves an alert to a visible tab, and takes it once it is visible itself', async () => {
    hidden = true;
    await open([reminder('a', 0)]);
    await pass(1);
    expect(stored()).toBeNull();
    hidden = false;
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(alertTexts()).toEqual(['Text a']);
  });

  it('forgets everything on sign-out, and a check in progress does not write it back', async () => {
    let authChanged;
    firebaseAuth.onAuthStateChanged.mockImplementationOnce((_auth, next) => { authChanged = next; next({ uid: 'u1' }); return () => {}; });
    await open([reminder('a', 0)]);
    expect(stored().uid).toBe('u1');

    let release;
    vi.stubGlobal('navigator', Object.create(navigator, {
      locks: { value: { request: (_name, action) => new Promise(resolve => { release = () => resolve(action()); }) } }
    }));
    const waiting = claimAlerts({ uid: 'u1', reminders: [reminder('b', 0)], isCurrent: () => true, hidden: false, openedAt: 0, notify: () => false });
    await act(async () => { authChanged(null); });
    expect(stored()).toBeNull();
    release();
    expect(await waiting).toEqual([]);
    expect(stored()).toBeNull();
    expect(alertTexts()).toEqual([]);
  });

  it('does not use the records of another account', async () => {
    const mine = reminder('a', 0);
    localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify({ uid: 'somebody', seen: { [`a|${mine.date}|${mine.time}`]: 0 } }));
    await open([mine]);
    expect(alertTexts()).toEqual(['Text a']);
  });

  it('drops old records, and still alerts once when nothing can be stored', async () => {
    await open([reminder('a', 0)]);
    const { uid } = stored();
    localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify({ uid, seen: { 'x|2026-06-01|09:00': 0, 'y|2026-06-09|09:00': 0 } }));
    await reload();
    expect(Object.keys(stored().seen).map(k => k[0]).sort()).toEqual(['a', 'y']);

    clearReminderAlerts();
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('full'); });
    await reload();
    expect(alertTexts()).toEqual(['Text a']);
    await press('Dismiss');
    await pass(2);
    expect(alertTexts()).toEqual([]);
  });

  describe('browser notifications', () => {
    it('are sent only when BitHab is not in front, once', async () => {
      const { made } = stubNotification('granted');
      await open([reminder('a', 0), reminder('b', -2)]);
      expect(made).toEqual([]);
      hasFocus = false;
      await pass(3);
      expect(made.map(n => n.title)).toEqual(['Text b']);
    });

    it('are sent by a hidden tab after leaving a visible one the time to alert', async () => {
      const { made } = stubNotification('granted');
      hidden = true;
      await open([reminder('late', 300), reminder('a', 0)]);
      expect(made).toEqual([]);
      await pass(1);
      expect(made.map(n => n.title)).toEqual(['Text a', 'You missed a reminder']);
      expect(alertTexts()).toEqual(['You missed a reminder', 'Text a']);
    });

    it('are asked for only after a click, with an answer in words', async () => {
      const { made, Fake } = stubNotification('default');
      render(<AlertSettings />);
      expect(screen.getByText('Alerts show only while BitHab is open in your browser.')).toBeInTheDocument();
      expect(Fake.requestPermission).not.toHaveBeenCalled();
      Fake.requestPermission.mockImplementation(async () => { Fake.permission = 'granted'; return 'granted'; });
      await press('Also show browser notifications');
      expect(screen.getByRole('status')).toHaveTextContent('Browser notifications are on.');
      expect(made.map(n => n.title)).toEqual(['BitHab notifications are on']);
    });

    it('explain when they are blocked, and the alert in the app still shows', async () => {
      const { Fake } = stubNotification('default');
      Fake.requestPermission.mockImplementation(async () => { Fake.permission = 'denied'; return 'denied'; });
      const settings = render(<AlertSettings />);
      await press('Also show browser notifications');
      expect(screen.getByRole('status')).toHaveTextContent('Browser notifications are blocked for this site');
      settings.unmount();
      hasFocus = false;
      await open([reminder('a', 0)]);
      expect(alertTexts()).toEqual(['Text a']);
    });

    it('explain when the browser has none', async () => {
      vi.stubGlobal('Notification', undefined);
      render(<AlertSettings />);
      expect(screen.getByText(/This browser cannot show notifications/)).toBeInTheDocument();
      await open([reminder('a', 0)]);
      expect(alertTexts()).toEqual(['Text a']);
    });

    // Last: the page remembers that they do not work until it is loaded again
    it('explain when the browser allows them and still cannot show one', async () => {
      const { Fake } = stubNotification('default', function Broken() { throw new TypeError('Illegal constructor'); });
      Fake.requestPermission.mockImplementation(async () => { Fake.permission = 'granted'; return 'granted'; });
      render(<AlertSettings />);
      await press('Also show browser notifications');
      expect(screen.getByRole('status')).toHaveTextContent('This browser cannot show notifications');
      hidden = true;
      await open([reminder('a', 0)]);
      await pass(1);
      expect(stored()).toBeNull();
    });
  });
});
