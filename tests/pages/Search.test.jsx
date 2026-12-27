import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { getDoc, onSnapshot } from '../../src/api/documents';
import { afterEach, beforeEach, describe, expect, it, vi, onTestFinished } from 'vitest';
import App from '../../src/App';
import { CURRENT_TERMS_VERSION } from '../../src/config/legal';

const STORED = {
  agreed_to_terms: true,
  terms_version: CURRENT_TERMS_VERSION,
  notes: [{ id: 'n1', type: 'general', title: 'Plans', content: 'Find the needle', createdAt: 1, updatedAt: 1 }],
  lists: [{ id: 'l1', title: 'Sewing', type: 'checklist', createdAt: 1, items: [{ id: 'i1', text: 'Thread', completed: false }, { id: 'i2', text: 'Needle set', completed: false }] }],
  goals: [{ id: 'g1', name: 'Sew', completed: true, createdAt: 1, subgoals: [{ id: 's1', name: 'Buy a needle', completed: false }] }],
  activities: [{ id: 'a1', name: 'Needlework', createdAt: 1, subActivities: [] }, { id: 'a2', name: 'Old needle habit', createdAt: 1, archivedAt: 5, subActivities: [] }],
  reminders: [{ id: 'r1', text: 'Return the needle', date: '2030-01-01', time: '09:00', completed: false, createdAt: 1 }]
};
let answer;
const original = {};

async function open() {
  window.history.replaceState(null, '', '/search');
  render(<App />);
  return screen.findByRole('searchbox', { name: 'Search' }, { timeout: 15000 });
}
const type = (value) => act(async () => { fireEvent.change(screen.getByRole('searchbox'), { target: { value } }); });
const group = (name) => within(screen.getByRole('region', { name }));

describe('Search page', () => {
  beforeEach(() => {
    original.getDoc = getDoc.getMockImplementation();
    original.onSnapshot = onSnapshot.getMockImplementation();
    window.localStorage.clear();
    answer = () => Promise.resolve({ exists: () => true, data: () => STORED });
    const isRoot = (ref) => ref?.path?.startsWith('users/') && ref.path.split('/').length === 2;
    getDoc.mockImplementation(ref => (isRoot(ref) ? answer() : Promise.resolve({ exists: () => false, data: () => ({}) })));
    onSnapshot.mockImplementation(() => () => {});
  });
  afterEach(() => {
    getDoc.mockImplementation(original.getDoc);
    onSnapshot.mockImplementation(original.onSnapshot);
    window.history.replaceState(null, '', '/');
  });

  it('groups the results by type and marks the matched text', async () => {
    const input = await open();
    expect(input).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Search in your notes, lists, goals, habits and reminders.');
    await waitFor(() => expect(screen.getByRole('status')).not.toHaveTextContent('Still loading'));

    await type('NEEDLE');
    expect(screen.getByRole('status')).toHaveTextContent('6 results');
    expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent.trim())).toEqual(['Notes (1)', 'Lists (1)', 'Goals (1)', 'Habits (2)', 'Reminders (1)']);
    expect([...document.querySelectorAll('mark')].map(m => m.textContent)).toEqual(['needle', 'Needle', 'needle', 'Needle', 'needle', 'needle']);
    expect(group(/Habits/).getByText('Archived')).toBeInTheDocument();
  });

  it('says so when nothing is found', async () => {
    await open();
    await waitFor(() => expect(screen.getByRole('status')).not.toHaveTextContent('Still loading'));
    await type('haystack');
    expect(screen.getByRole('status')).toHaveTextContent('Nothing found.');
    await type('   ');
    expect(screen.getByRole('status')).toHaveTextContent('Search in your notes');
  });

  it('says what is not loaded yet instead of that nothing is found', async () => {
    let arrive;
    const waiting = new Promise(resolve => { arrive = () => resolve({ exists: () => true, data: () => STORED }); });
    let isFirst = true;
    // The consent check reads the document first and has to be answered
    answer = () => { if (isFirst) { isFirst = false; return Promise.resolve({ exists: () => true, data: () => STORED }); } return waiting; };
    await open();
    await type('needle');
    expect(screen.getByRole('status')).toHaveTextContent(/Nothing found so far\. Still loading your .*reminders/);
    await act(async () => { arrive(); });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('6 results'));
  });

  it('says what could not be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let isFirst = true;
    answer = () => { if (isFirst) { isFirst = false; return Promise.resolve({ exists: () => true, data: () => STORED }); } return Promise.reject(new Error('offline')); };
    await open();
    expect(await screen.findByText(/Could not load your .*goals.*, so they are not searched/)).toBeInTheDocument();
    console.error.mockRestore();
  });

  it.each([
    [/Goals/, '/goals', () => document.querySelector('[data-id="s1"]')],
    [/Habits/, '/activities', () => document.querySelector('[data-id="a1"]')],
    [/Reminders/, '/reminders', () => document.querySelector('[data-id="r1"]')],
    [/Lists/, '/lists', () => document.querySelector('[role="dialog"] [data-id="i2"]')],
    [/Notes/, '/notes', () => document.querySelector('[data-note-id="n1"] textarea')]
  ])('opens a result of %s at its item, once, and never keeps the search text', async (name, path, element) => {
    // jsdom has no scrollIntoView. Focus alone is not enough: Safari on iPhone does not scroll to it.
    const scrolled = [];
    Element.prototype.scrollIntoView = function scrollIntoView() { scrolled.push(this); };
    onTestFinished(() => { delete Element.prototype.scrollIntoView; });
    await open();
    await waitFor(() => expect(screen.getByRole('status')).not.toHaveTextContent('Still loading'));
    await type('needle');
    await act(async () => { fireEvent.click(group(name).getAllByRole('link')[0]); });
    await waitFor(() => { expect(element()).toBeInTheDocument(); expect(element()).toHaveFocus(); }, { timeout: 15000 });
    expect(scrolled).toContain(element());

    expect(window.location.pathname + window.location.search + window.location.hash).toBe(path);
    expect(window.history.state?.usr ?? null).toBeNull();
    const kept = JSON.stringify([{ ...window.localStorage }, { ...window.sessionStorage }, window.history.state, document.cookie]);
    expect(kept).not.toMatch(/needle/i);
  });

  it('opens an archived habit in its section', async () => {
    await open();
    await waitFor(() => expect(screen.getByRole('status')).not.toHaveTextContent('Still loading'));
    await type('old needle');
    await act(async () => { fireEvent.click(screen.getByRole('link', { name: /Old needle habit/ })); });
    await waitFor(() => expect(document.querySelector('.archived-activities [data-id="a2"]')).toHaveFocus(), { timeout: 15000 });
  });
});
