import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';
import { NoteProvider, useNotes } from '../../src/context/NoteContext';
import { AuthProvider } from '../../src/context/AuthContext';

const wrapper = ({ children }) => <AuthProvider><NoteProvider>{children}</NoteProvider></AuthProvider>;
const BASE = 'users/test-user-123';
const DAY = '2026-01-20';
let hook;
let emit;
let root;
let dailyCopies;
const api = () => hook.result.current;
const daily = (content, more) => ({ id: 'n1', type: 'daily', title: DAY, date: DAY, content, favorite: false, isFavorite: false, createdAt: 1, updatedAt: 1, ...more });
const shown = () => api().notes.map(n => [n.content, n.favorite, n.isFavorite]);
const hear = (notes, metadata) => act(async () => emit({ exists: () => true, data: () => ({ notes }), metadata }));
const writes = () => firestore.setDoc.mock.calls.length;

async function open(notes) {
  root = { notes };
  hook = renderHook(() => useNotes(), { wrapper });
  await waitFor(() => expect(api().status).toBe('ready'));
  firestore.setDoc.mockClear();
}

describe('one daily note per day', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dailyCopies = [];
    firestore.doc.mockImplementation((_db, ...segments) => ({ path: segments.join('/') }));
    firestore.collection.mockImplementation((_db, ...segments) => ({ path: segments.join('/') }));
    firestore.getDoc.mockImplementation(async () => ({ exists: () => true, data: () => root }));
    firestore.getDocs.mockImplementation(async (ref) => {
      const found = ref.path.endsWith('/notes') ? dailyCopies : [];
      return { empty: found.length === 0, forEach: (visit) => found.forEach(n => visit({ id: n.date, data: () => n })) };
    });
    firestore.onSnapshot.mockImplementation((ref, next) => { if (ref.path === BASE) emit = next; return () => {}; });
    firestore.setDoc.mockImplementation(async (ref, payload) => { if (ref.path === BASE) Object.assign(root, payload); });
  });

  it('returns the note a day has and stores nothing when a blank one is added', async () => {
    await open([daily('Plans')]);

    let id;
    await act(async () => { id = await api().addNote(DAY, '', 'daily'); });

    expect(id).toBe('n1');
    expect(shown()).toEqual([['Plans', false, false]]);
    expect(writes()).toBe(0);
  });

  it.each([
    ['fills a blank note', '', 'Text', 'Text'],
    ['adds to a note with other text', 'Plans', 'Text', 'Plans\n\nText'],
    ['leaves the same text alone', 'Text', 'Text', 'Text'],
  ])('%s when text is added to a day that has a note', async (_name, before, added, after) => {
    await open([daily(before)]);

    await act(async () => { await api().addNote(DAY, added, 'daily'); });

    expect(api().notes.map(n => [n.id, n.content])).toEqual([['n1', after]]);
  });

  it('resolves with the id of a new note', async () => {
    await open([]);
    let id;
    await act(async () => { id = await api().addNote(DAY, '', 'daily'); });

    expect(api().notes.map(n => n.id)).toEqual([id]);
  });

  it.each([
    ['before', [daily('', { id: 'blank' }), daily('Plans')]],
    ['after', [daily('Plans'), daily('', { id: 'blank', favorite: true })]],
  ])('shows the text when a blank note for the same day is stored %s it', async (_name, notes) => {
    await open(notes);

    expect(api().notes.map(n => [n.id, n.content])).toEqual([['n1', 'Plans']]);
    await hear(notes);
    expect(api().notes.map(n => [n.id, n.content])).toEqual([['n1', 'Plans']]);
  });

  it('takes over text that was cleared and a star that was removed on another device', async () => {
    await open([daily('Plans', { favorite: true, isFavorite: true })]);
    await hear([daily('Plans', { favorite: true, isFavorite: true })]);

    await hear([daily('Plans')]);
    expect(shown()).toEqual([['Plans', false, false]]);

    await hear([daily('')]);
    expect(shown()).toEqual([['', false, false]]);
  });

  it('takes over a clear that follows a change made here', async () => {
    await open([daily('')]);
    await act(async () => { await api().updateNote('n1', { content: 'Typed here' }); });
    // This device hears its own write once, before the server confirms it
    await hear(root.notes, { hasPendingWrites: true });

    await hear([daily('')]);

    expect(shown()).toEqual([['', false, false]]);
  });

  // The listener also fires for goals, schedules and everything else in the document
  it('keeps text and a star that only the sub-collection holds when something unrelated changes', async () => {
    dailyCopies = [{ date: DAY, content: 'Only here', favorite: true }];
    await open([daily('')]);
    expect(shown()).toEqual([['Only here', true, true]]);

    await hear([daily('')]);
    await hear([daily('')]);

    expect(shown()).toEqual([['Only here', true, true]]);
  });

  describe('when two different texts are stored for a day', () => {
    const both = () => [daily('First', { id: 'a', favorite: true, isFavorite: true }), daily('Second', { id: 'b' })];
    const listed = () => api().notes.map(n => [n.type, n.title, n.content, n.favorite]);

    it('shows both, and stores both with the next save', async () => {
      await open(both());
      const expected = [['daily', DAY, 'Second', false], ['general', `${DAY} (another note)`, 'First', true]];
      expect(listed()).toEqual(expected);
      expect(writes()).toBe(0);

      await act(async () => { await api().addNote('Idea', 'Text', 'general'); });

      expect(root.notes.map(n => [n.type, n.title, n.content, n.favorite])).toEqual([['general', 'Idea', 'Text', false], ...expected]);
      await hear(root.notes);
      expect(listed()).toEqual([['general', 'Idea', 'Text', false], ...expected]);
    });

    it('gives the kept note the same id on every device and every read', async () => {
      await open(both());
      const id = api().notes[1].id;
      await hear(both());
      expect(api().notes.map(n => n.id)).toEqual(['b', id]);

      hook.unmount();
      await open(both());
      expect(api().notes.map(n => n.id)).toEqual(['b', id]);
    });

    it('keeps every different text once, and no equal or blank one', async () => {
      await open([daily('One', { id: 'a' }), daily(' One ', { id: 'b' }), daily('', { id: 'c' }), daily('Two', { id: 'd' }), daily('Three', { id: 'e' }), daily('Three\n', { id: 'f' }), daily('  ', { id: 'g' })]);

      expect(api().notes.map(n => n.content.trim())).toEqual(['Three', 'One', 'Two']);
      expect(new Set(api().notes.map(n => n.id)).size).toBe(3);
    });

    it('makes no note of an older copy in the sub-collection', async () => {
      dailyCopies = [{ date: DAY, content: 'Older text' }];
      await open([daily('Plans')]);

      expect(api().notes.map(n => n.content)).toEqual(['Plans']);
    });

    it('does not bring the kept note back after it is deleted', async () => {
      await open(both());
      await act(async () => { await api().deleteNote(api().notes[1].id); });
      expect(root.notes.map(n => n.id)).toEqual(['b']);

      hook.unmount();
      await open(root.notes);
      expect(api().notes.map(n => n.content)).toEqual(['Second']);
    });

    it('keeps the other text when the note of the day is deleted', async () => {
      await open(both());
      await act(async () => { await api().deleteNote('b'); });

      expect(root.notes.map(n => n.content)).toEqual(['First']);
    });
  });
});
