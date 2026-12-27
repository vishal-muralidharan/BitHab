// What people see when a feature flag is off. The flags come from the document, as in the real app.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { onAuthStateChanged } from '../../src/api/auth';
import { getDoc, onSnapshot } from '../../src/api/documents';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { CURRENT_TERMS_VERSION } from '../../src/config/legal';
import { FeatureFlagProvider } from '../../src/context/FeatureFlagContext';

const STORED = {
  agreed_to_terms: true,
  terms_version: CURRENT_TERMS_VERSION,
  goals: [{ id: 'g1', name: 'Needle goal', completed: false, createdAt: 1, subgoals: [] }],
  activities: [{ id: 'a1', name: 'Needlework', createdAt: 1, subActivities: [] }],
  reminders: [{ id: 'r1', text: 'Return the needle', date: '2099-01-01', time: '09:00', completed: false, createdAt: 1 }]
};
const original = {};
let sendFlags;

/** Opens a page with these flags saved, and waits for its heading or another element. */
async function open(path, saved, find) {
  onSnapshot.mockImplementation((ref, next) => {
    if (ref?.path === 'system_config/feature_flags') {
      sendFlags = (data) => next({ exists: () => true, data: () => data });
      sendFlags(saved);
    }
    return () => {};
  });
  window.history.replaceState(null, '', path);
  const { container } = render(<FeatureFlagProvider><App /></FeatureFlagProvider>);
  await find();
  return container;
}
const heading = (name) => () => screen.findByRole('heading', { name }, { timeout: 15000 });
const linksTo = (container, path) => container.querySelectorAll(`a[href="${path}"]`).length;

describe('feature flags in the app', () => {
  beforeEach(() => {
    original.getDoc = getDoc.getMockImplementation();
    original.onSnapshot = onSnapshot.getMockImplementation();
    original.onAuth = onAuthStateChanged.getMockImplementation();
    window.localStorage.clear();
    getDoc.mockImplementation(async (ref) => {
      const isRoot = ref?.path?.startsWith('users/') && ref.path.split('/').length === 2;
      return { exists: () => isRoot, data: () => (isRoot ? STORED : {}) };
    });
  });
  afterEach(() => {
    getDoc.mockImplementation(original.getDoc);
    onSnapshot.mockImplementation(original.onSnapshot);
    onAuthStateChanged.mockImplementation(original.onAuth);
    window.history.replaceState(null, '', '/');
  });

  it.each([
    ['goals', '/goals'],
    ['notes', '/notes'],
    ['reminders', '/reminders'],
    ['lists', '/lists'],
    ['search', '/search'],
    ['focus', '/focus'],
    ['themes', '/themes'],
    ['history', '/history'],
    ['scheduleActivities', '/schedule-activities']
  ])('"%s" closes %s and takes away its links', async (flag, path) => {
    const container = await open(path, { [flag]: false }, heading('This page is off for now'));
    expect(linksTo(container, path)).toBe(0);
    // The focus pages have no navigation, so the notice itself leads back
    expect(linksTo(container, '/')).toBeGreaterThan(0);
  });

  it.each([
    ['/deep-focus', { deepFocus: false }],
    ['/deep-focus', { focus: false }],
    ['/analytics', { focusInsights: false }],
    ['/analytics', { focus: false }]
  ])('%s is closed with %o', async (path, saved) => {
    await open(path, saved, heading('This page is off for now'));
  });

  it('shows every page and card while nothing is switched off', async () => {
    const container = await open('/', {}, heading('Dashboard'));
    for (const path of ['/goals', '/notes', '/reminders', '/focus', '/lists', '/themes', '/search']) {
      expect(linksTo(container, path)).toBeGreaterThan(0);
    }
    for (const name of ['Goals', 'Notes', 'Reminders']) {
      expect(within(container.querySelector('.main-layout')).getByRole('heading', { name })).toBeInTheDocument();
    }
  });

  it('takes the cards off the dashboard, and brings them back without a reload', async () => {
    const container = await open('/', { goals: false, notes: false, reminders: false }, heading('Dashboard'));
    const cards = () => within(container.querySelector('.main-layout')).queryAllByRole('heading', { name: /^(Goals|Notes|Reminders)$/ });
    expect(cards()).toHaveLength(0);
    expect(container.querySelector('.right-column')).toBeNull();
    act(() => sendFlags({}));
    expect(cards()).toHaveLength(3);
  });

  it('does not search in a feature that is off', async () => {
    await open('/search', { goals: false, reminders: false }, () => screen.findByRole('searchbox', { name: 'Search' }, { timeout: 15000 }));
    expect(screen.getByRole('status')).toHaveTextContent('Search in your notes, lists and habits.');
    act(() => { fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'needle' } }); });
    await waitFor(() => expect(screen.getByRole('region', { name: /Habits/ })).toBeInTheDocument());
    expect(screen.queryByRole('region', { name: /Goals|Reminders/ })).toBeNull();
  });

  it('keeps the reminders page without its alerts and calendar button', async () => {
    await open('/reminders', { reminderAlerts: false, calendarExport: false }, () => screen.findByText('Return the needle', {}, { timeout: 15000 }));
    expect(screen.queryByRole('button', { name: 'Add to calendar' })).toBeNull();
    expect(screen.queryByText(/^Alerts?/)).toBeNull();
    act(() => sendFlags({}));
    expect(screen.getByRole('button', { name: 'Add to calendar' })).toBeInTheDocument();
  });

  it('keeps account deletion and data export when the settings extras are off', async () => {
    const container = await open('/settings', { themes: false, changePassword: false, restoreData: false }, heading('Settings'));
    expect(screen.queryByRole('button', { name: 'Change password' })).toBeNull();
    expect(container.querySelector('#settings-theme-gallery-link')).toBeNull();
    expect(container.querySelector('#settings-signout-btn')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /delete/i })).toBeInTheDocument();
    act(() => container.querySelector('#settings-dpdp-link').click());
    expect(await screen.findByText('Download My Data (.json)', {}, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.queryByText('Restore from a File')).toBeNull();
  });

  it('sends the register page to the login page when new accounts are off', async () => {
    onAuthStateChanged.mockImplementation((_, next) => { next(null); return () => {}; });
    const container = await open('/register', { signup: false }, () => screen.findByRole('button', { name: 'Login' }, { timeout: 15000 }));
    expect(window.location.pathname).toBe('/login');
    expect(linksTo(container, '/register')).toBe(0);
    act(() => sendFlags({}));
    expect(linksTo(container, '/register')).toBe(1);
  });

  it('ignores a saved value that is not true or false', async () => {
    const container = await open('/', { goals: 0, notes: 'no', other: false }, heading('Dashboard'));
    expect(linksTo(container, '/goals')).toBeGreaterThan(0);
    expect(linksTo(container, '/notes')).toBeGreaterThan(0);
  });

  it('keeps every feature when the flags cannot be read', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    onSnapshot.mockImplementation((ref, next, fail) => { if (ref?.path === 'system_config/feature_flags') fail(new Error('offline')); return () => {}; });
    window.history.replaceState(null, '', '/');
    const { container } = render(<FeatureFlagProvider><App /></FeatureFlagProvider>);
    await heading('Dashboard')();
    expect(linksTo(container, '/goals')).toBeGreaterThan(0);
    quiet.mockRestore();
  });
});
