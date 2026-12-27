import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';
import { NoteProvider, useNotes } from '../../src/context/NoteContext';
import { AuthProvider } from '../../src/context/AuthContext';

const wrapper = ({ children }) => <AuthProvider><NoteProvider>{children}</NoteProvider></AuthProvider>;
let hook;
let emit;
let root;
let subs;
const api = () => hook.result.current;
const BASE = 'users/test-user-123';
const note = (id, content = id) => ({ id, type: 'general', title: id, content, date: null, createdAt: 1, updatedAt: 1 });
const shown = () => api().notes.map(n => n.id).sort();
const storedIds = () => root.notes.map(n => n.id).sort();

// What another tab, or this tab's own pending write, makes the listener hear
const hear = (notes, metadata) => act(async () => emit({ exists: () => true, data: () => ({ notes }), metadata }));

async function open() {
  hook = renderHook(() => useNotes(), { wrapper });
  await waitFor(() => expect(api().status).toBe('ready'));
}

describe('notes deleted in another tab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    root = { notes: [note('a'), note('b')] };
    subs = [];
    firestore.doc.mockImplementation((_db, ...segments) => ({ path: segments.join('/') }));
    firestore.getDoc.mockImplementation(async () => ({ exists: () => true, data: () => root }));
    firestore.getDocs.mockImplementation(async (ref) => {
      const found = ref.path?.endsWith('generalNotes') ? subs : [];
      return { empty: found.length === 0, forEach: (visit) => found.forEach(n => visit({ id: n.id, data: () => n })) };
    });
    firestore.collection.mockImplementation((_db, ...segments) => ({ path: segments.join('/') }));
    firestore.onSnapshot.mockImplementation((ref, next) => { if (ref.path === BASE) emit = next; return () => {}; });
    firestore.setDoc.mockImplementation(async (ref, payload) => { if (ref.path === BASE) Object.assign(root, payload); });
  });

  it('disappears here and is not written back by the next save', async () => {
    await open();
    await hear([note('b')]);
    expect(shown()).toEqual(['b']);

    await act(async () => { await api().toggleFavorite('b'); });

    expect(storedIds()).toEqual(['b']);
  });

  it('disappears when it was the last one', async () => {
    await open();
    await hear([]);

    expect(shown()).toEqual([]);
  });

  it('keeps a note that only the sub-collection holds', async () => {
    root = { notes: [] };
    subs = [note('only-sub')];
    // The copy into the stored list fails, so the list never held it
    firestore.setDoc.mockRejectedValue(new Error('offline'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await open();

    await hear([note('other')]);

    expect(shown()).toEqual(['only-sub', 'other']);
  });

  it.each([
    ['a cached list', { fromCache: true }],
    ['a list with unconfirmed writes', { hasPendingWrites: true }]
  ])('removes nothing on %s', async (_, metadata) => {
    await open();
    await hear([note('b')], metadata);

    expect(shown()).toEqual(['a', 'b']);
  });

  it('removes a note that was added here and then deleted elsewhere', async () => {
    await open();
    await act(async () => { await api().saveNotes([...api().notes, note('c')]); });
    await hear(root.notes, { hasPendingWrites: true });

    await hear([note('a'), note('b')]);

    expect(shown()).toEqual(['a', 'b']);
  });
});
