import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';
import { NoteProvider, useNotes } from '../../src/context/NoteContext';
import { AuthProvider } from '../../src/context/AuthContext';

const wrapper = ({ children }) => <AuthProvider><NoteProvider>{children}</NoteProvider></AuthProvider>;
const BASE = 'users/test-user-123';
const DAILY = `${BASE}/notes/2026-01-20`;
const GENERAL = `${BASE}/generalNotes/idea`;
const note = (id, content, more) => ({ id, type: 'general', title: id, date: null, content, favorite: false, isFavorite: false, createdAt: 1, updatedAt: 1, ...more });
const daily = (content, more) => note('day', content, { type: 'daily', title: '2026-01-20', date: '2026-01-20', ...more });

// An in-memory database that survives a remount, like a reload
let files;
let cached;
let hook;
const api = () => hook.result.current;
const root = () => files[BASE];
const shown = () => api().notes.map(n => n.content).sort();
const stored = () => root().notes.map(n => n.content).sort();
const copyReads = () => firestore.getDocs.mock.calls.length;
const doc = (path) => ({ exists: () => path in files, data: () => files[path], metadata: { fromCache: cached } });
const set = (ref, data) => { files = { ...files, [ref.path]: { ...files[ref.path], ...data } }; };

async function open(status = 'ready') {
  hook?.unmount();
  hook = renderHook(() => useNotes(), { wrapper });
  await waitFor(() => expect(api().status).toBe(status));
}

beforeEach(() => {
  vi.clearAllMocks();
  hook = null;
  cached = false;
  files = {
    [BASE]: { goals: ['untouched'] },
    [DAILY]: { note: 'Daily copy', date: '2026-01-20', favorite: true },
    [GENERAL]: { title: 'Idea', content: 'General copy' }
  };
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  firestore.doc.mockImplementation((_db, ...segments) => ({ path: segments.join('/') }));
  firestore.collection.mockImplementation((_db, ...segments) => ({ path: segments.join('/') }));
  firestore.getDoc.mockImplementation(async (ref) => doc(ref.path));
  firestore.getDocs.mockImplementation(async (ref) => {
    const found = Object.keys(files).filter(path => path.startsWith(`${ref.path}/`));
    return { empty: !found.length, metadata: { fromCache: cached }, forEach: visit => found.forEach(path => visit({ id: path.split('/').at(-1), data: () => files[path] })) };
  });
  firestore.onSnapshot.mockImplementation(() => () => {});
  firestore.setDoc.mockImplementation(async (ref, data) => set(ref, data));
  firestore.deleteDoc.mockImplementation(async (ref) => { delete files[ref.path]; });
  firestore.runTransaction.mockImplementation(async (_db, run) => run({ get: async ref => doc(ref.path), set }));
});

describe('the user document as the only home of notes', () => {
  it.each([
    ['nothing', undefined, false, []],
    ['only the user document', [note('a', 'Root')], false, ['Root']],
    ['only the copies', undefined, true, ['Daily copy', 'General copy']],
    ['both', [note('a', 'Root'), daily('Newer')], true, ['General copy', 'Newer', 'Root']]
  ])('ends with every note there when %s had notes', async (_name, notes, copies, expected) => {
    if (notes) files[BASE].notes = notes;
    if (!copies) { delete files[DAILY]; delete files[GENERAL]; }
    const before = Object.keys(files);
    await open();

    expect(shown()).toEqual(expected);
    expect(stored()).toEqual(expected);
    expect(root().notesMigratedAt).toEqual(expect.any(Number));
    expect(root().goals).toEqual(['untouched']);
    // No copy is deleted
    expect(Object.keys(files)).toEqual(before);
    expect(JSON.stringify(root())).not.toContain('undefined');
  });

  it('keeps the title, day and star of a copy', async () => {
    await open();
    expect(root().notes.map(n => [n.id, n.type, n.title, n.date, n.favorite])).toEqual([
      ['2026-01-20', 'daily', '2026-01-20', '2026-01-20', true],
      ['idea', 'general', 'Idea', null, false]
    ]);
  });

  it('reads the copies once, and a second visit changes nothing', async () => {
    await open();
    const after = JSON.stringify(files);
    firestore.getDocs.mockClear();
    firestore.runTransaction.mockClear();
    await open();

    expect(shown()).toEqual(['Daily copy', 'General copy']);
    expect(copyReads()).toBe(0);
    expect(firestore.runTransaction).not.toHaveBeenCalled();
    expect(JSON.stringify(files)).toBe(after);
  });

  it('takes over the fields of older versions once', async () => {
    delete files[DAILY];
    delete files[GENERAL];
    Object.assign(files[BASE], { dailyNotes: { '2026-01-02': 'Old day' }, generalNotes: { idea2: { title: 'Plan', note: 'Old idea', favorite: true } } });
    await open();
    expect(root().notes).toHaveLength(2);
    expect(root().notes).toContainEqual(expect.objectContaining({ id: 'note_2026-01-02', type: 'daily', date: '2026-01-02', content: 'Old day' }));
    expect(root().notes).toContainEqual(expect.objectContaining({ id: 'idea2', type: 'general', title: 'Plan', content: 'Old idea', favorite: true }));

    await act(async () => { await api().deleteNote('idea2'); });
    await open();
    expect(shown()).toEqual(['Old day']);
  });

  it.each([
    ['a copy cannot be read', () => firestore.getDocs.mockRejectedValue(new Error('unavailable'))],
    ['the answer comes from the cache', () => { cached = true; }]
  ])('moves nothing and allows no change when %s', async (_name, breakIt) => {
    breakIt();
    const before = JSON.stringify(files);
    await open('error');

    await expect(api().addNote('x', 'y', 'general')).rejects.toMatchObject({ code: 'not-loaded' });
    expect(firestore.runTransaction).not.toHaveBeenCalled();
    expect(JSON.stringify(files)).toBe(before);
  });

  it('works on when the move fails, and the next save finishes it', async () => {
    firestore.runTransaction.mockRejectedValue(new Error('aborted'));
    await open();
    expect(shown()).toEqual(['Daily copy', 'General copy']);
    expect(root().notesMigratedAt).toBeUndefined();

    // Without the mark, the copy would fill the emptied note again
    await act(async () => { await api().updateNote('idea', { content: '' }); });
    await open();

    expect(root().notesMigratedAt).toEqual(expect.any(Number));
    expect(shown()).toEqual(['', 'Daily copy']);
  });

  it('does not bring back a note that another device deletes during the move', async () => {
    firestore.runTransaction.mockImplementation(async (_db, run) => {
      delete files[GENERAL];
      return run({ get: async ref => doc(ref.path), set });
    });
    await open();
    expect(stored()).toEqual(['Daily copy']);
  });

  it('leaves the document alone when another device moved the notes first', async () => {
    firestore.runTransaction.mockImplementation(async (_db, run) => {
      set({ path: BASE }, { notes: [note('b', 'From the other device')], notesMigratedAt: 5 });
      return run({ get: async ref => doc(ref.path), set });
    });
    await open();
    expect(root()).toMatchObject({ notesMigratedAt: 5, notes: [{ id: 'b' }] });
  });

  it('writes no new copy, and deletes the old one with its note', async () => {
    await open();
    await act(async () => { await api().addNote('New', 'Text', 'general'); });
    await act(async () => { await api().updateNote('idea', { content: 'Changed' }); });
    expect(Object.keys(files)).toEqual([BASE, DAILY, GENERAL]);
    expect(files[GENERAL].content).toBe('General copy');

    await act(async () => { await api().deleteNote('idea'); });
    expect(Object.keys(files)).toEqual([BASE, DAILY]);
    await open();
    expect(shown()).toEqual(['Daily copy', 'Text']);
  });

  it('moves nothing when the result would pass the storage limit', async () => {
    files[GENERAL].content = 'x'.repeat(950000);
    await open();

    expect(api().notes).toHaveLength(2);
    expect(root().notes).toBeUndefined();
    expect(root().notesMigratedAt).toBeUndefined();
  });
});
