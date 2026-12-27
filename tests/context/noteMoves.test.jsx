import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';
import { NoteProvider, useNotes } from '../../src/context/NoteContext';
import { AuthProvider } from '../../src/context/AuthContext';

const wrapper = ({ children }) => <AuthProvider><NoteProvider>{children}</NoteProvider></AuthProvider>;
let hook;
const api = () => hook.result.current;

// An in-memory user document and sub-collections that survive a remount, like a reload
let root;
let subs;
const BASE = 'users/test-user-123';
const snapshot = (entries) => ({
  empty: entries.length === 0,
  forEach: (visit) => entries.forEach(([id, data]) => visit({ id, data: () => data })),
});
const stored = () => Object.keys(subs).map(path => path.slice(BASE.length + 1)).sort();
const shown = () => api().notes.map(note => `${note.date}:${note.content}`).sort();

async function open() {
  hook = renderHook(() => useNotes(), { wrapper });
  await waitFor(() => expect(api().status).toBe('ready'));
}

async function reload() {
  hook.unmount();
  await open();
}

const change = (run) => act(async () => { await run(); });
const seed = (date, content) => { subs[`${BASE}/notes/${date}`] = { content }; };
const idOf = (date) => api().notes.find(note => note.date === date).id;

describe('notes that are moved or deleted stay that way', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    root = { notes: [] };
    subs = {};
    // The mock in tests/setup.js drops every path segment after the user id
    firestore.doc.mockImplementation((_db, ...segments) => ({ id: segments.at(-1), path: segments.join('/') }));
    firestore.getDoc.mockImplementation(async () => ({ exists: () => true, data: () => root }));
    firestore.getDocs.mockImplementation(async (ref) => snapshot(
      Object.entries(subs)
        .filter(([path]) => path.startsWith(`${ref.path}/`))
        .map(([path, data]) => [path.split('/').at(-1), data])
    ));
    firestore.onSnapshot.mockImplementation(() => () => {});
    firestore.setDoc.mockImplementation(async (ref, payload) => {
      if (ref.path === BASE) Object.assign(root, payload);
      else subs[ref.path] = { ...subs[ref.path], ...payload };
    });
    firestore.deleteDoc.mockImplementation(async (ref) => { delete subs[ref.path]; });
  });

  it('does not bring back the old date after a note is moved', async () => {
    seed('2025-01-02', 'note');
    await open();

    await change(() => api().updateNote(idOf('2025-01-02'), { date: '2025-01-05' }));
    await reload();

    expect(shown()).toEqual(['2025-01-05:note']);
    // The old copy is gone and no new one is made: the user document holds the note
    expect(stored()).toEqual([]);
  });

  it('leaves only the last date after several moves, as when a year is typed', async () => {
    seed('2025-01-02', 'note');
    await open();
    const id = idOf('2025-01-02');

    await change(() => api().updateNote(id, { date: '0002-01-02' }));
    await change(() => api().updateNote(id, { date: '0020-01-02' }));
    await change(() => api().updateNote(id, { date: '2026-01-02' }));

    expect(stored()).toEqual([]);
    expect(root.notes.map(note => note.date)).toEqual(['2026-01-02']);
  });

  it('keeps the copy when a note is moved away and back', async () => {
    seed('2025-01-02', 'note');
    await open();
    const id = idOf('2025-01-02');

    await change(() => Promise.all([
      api().updateNote(id, { date: '2025-01-05' }),
      api().updateNote(id, { date: '2025-01-02' }),
    ]));

    expect(stored()).toEqual(['notes/2025-01-02']);
  });

  it('does not bring back a note that was moved and then deleted', async () => {
    seed('2025-01-02', 'note');
    await open();
    const id = idOf('2025-01-02');

    await change(() => api().updateNote(id, { date: '2025-01-05' }));
    await change(() => api().deleteNote(id));
    await reload();

    expect(shown()).toEqual([]);
  });

  // Two notes on one day would collapse into one on reload
  it('refuses a move to a day that has a note, and changes nothing', async () => {
    seed('2025-01-02', 'first');
    seed('2025-01-05', 'second');
    await open();
    firestore.setDoc.mockClear();

    await change(() => expect(api().updateNote(idOf('2025-01-02'), { date: '2025-01-05' }))
      .rejects.toMatchObject({ code: 'day-taken' }));

    expect(firestore.setDoc).not.toHaveBeenCalled();
    expect(firestore.deleteDoc).not.toHaveBeenCalled();
    expect(stored()).toEqual(['notes/2025-01-02', 'notes/2025-01-05']);
    expect(shown()).toEqual(['2025-01-02:first', '2025-01-05:second']);
    await reload();
    expect(shown()).toEqual(['2025-01-02:first', '2025-01-05:second']);
  });

  it('keeps the old copy when the date is cleared', async () => {
    seed('2025-01-02', 'note');
    await open();

    await change(() => api().updateNote(idOf('2025-01-02'), { date: '' }));

    expect(stored()).toEqual(['notes/2025-01-02']);
  });

  it('says so when the old copy of a moved note cannot be removed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    seed('2025-01-02', 'note');
    await open();
    firestore.deleteDoc.mockRejectedValue(new Error('unavailable'));

    await change(() => api().updateNote(idOf('2025-01-02'), { date: '2025-01-05' }));

    expect(shown()).toEqual(['2025-01-05:note']);
    expect(api().error).toMatch(/old copy/);
  });

  it('keeps the note and reports it when its copy cannot be deleted', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    seed('2025-01-02', 'note');
    await open();
    firestore.deleteDoc.mockRejectedValue(new Error('unavailable'));
    firestore.setDoc.mockClear();

    await act(async () => {
      await expect(api().deleteNote(idOf('2025-01-02'))).rejects.toThrow('unavailable');
    });

    expect(shown()).toEqual(['2025-01-02:note']);
    expect(firestore.setDoc).not.toHaveBeenCalled();
    expect(api().error).toMatch(/delete/);
  });
});
