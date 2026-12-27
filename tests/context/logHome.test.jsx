import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';
import { ScheduleProvider, useSchedule } from '../../src/context/ScheduleContext';
import { AuthProvider } from '../../src/context/AuthContext';

const wrapper = ({ children }) => <AuthProvider><ScheduleProvider>{children}</ScheduleProvider></AuthProvider>;
const BASE = 'users/test-user-123';
const COPIES = { '2026-01-20': ['gym'], '2026-01-21': ['gym', 'read'] };

// An in-memory database that survives a remount, like a reload
let files;
let cached;
let hook;
const api = () => hook.result.current;
const root = () => files[BASE];
const doc = (path) => ({ exists: () => path in files, data: () => files[path], metadata: { fromCache: cached } });
const set = (ref, data) => { files = { ...files, [ref.path]: { ...files[ref.path], ...data } }; };

async function open(status = 'ready') {
  hook?.unmount();
  hook = renderHook(() => useSchedule(), { wrapper });
  await waitFor(() => expect(api().status).toBe(status));
}

beforeEach(() => {
  vi.clearAllMocks();
  hook = null;
  cached = false;
  files = { [BASE]: { goals: ['untouched'] } };
  Object.entries(COPIES).forEach(([date, ids]) => { files[`${BASE}/logs/${date}`] = { loggedSubActivityIds: ids }; });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  firestore.doc.mockImplementation((_db, ...segments) => ({ path: segments.join('/') }));
  firestore.collection.mockImplementation((_db, ...segments) => ({ path: segments.join('/') }));
  firestore.getDoc.mockImplementation(async (ref) => doc(ref.path));
  firestore.getDocs.mockImplementation(async (ref) => {
    const found = Object.keys(files).filter(path => path.startsWith(`${ref.path}/`));
    return { empty: !found.length, metadata: { fromCache: cached }, forEach: visit => found.forEach(path => visit({ id: path.split('/').at(-1), data: () => files[path] })) };
  });
  firestore.onSnapshot.mockImplementation(() => () => {});
  firestore.setDoc.mockImplementation(async (ref, data) => set(ref, data));
  firestore.runTransaction.mockImplementation(async (_db, run) => run({ get: async ref => doc(ref.path), set }));
});

describe('the user document as the only home of logs', () => {
  it('takes over the copies once and deletes none', async () => {
    const before = Object.keys(files);
    await open();

    expect(api().logs).toEqual(COPIES);
    expect(root()).toEqual({ goals: ['untouched'], logs: COPIES, logsMigratedAt: expect.any(Number) });
    expect(Object.keys(files)).toEqual(before);

    const after = JSON.stringify(files);
    firestore.getDocs.mockClear();
    firestore.runTransaction.mockClear();
    await open();
    expect(api().logs).toEqual(COPIES);
    expect(firestore.getDocs).not.toHaveBeenCalled();
    expect(firestore.runTransaction).not.toHaveBeenCalled();
    expect(JSON.stringify(files)).toBe(after);
  });

  it('does not bring old logs back after every log is cleared', async () => {
    files[`${BASE}/logs/2026-01-21`] = { loggedSubActivityIds: [] };
    await open();
    await act(async () => { await api().toggleActivityLog('gym', '2026-01-20'); });
    expect(root().logs).toEqual({});

    await open();
    expect(api().logs).toEqual({});
  });

  it('writes to the user document only', async () => {
    await open();
    const before = Object.keys(files);
    await act(async () => { await api().toggleActivityLog('read', '2026-02-02'); });
    await act(async () => { await api().setDateStatus('gym', '2026-02-03', 'completed'); });
    await act(async () => { await api().purgeTargets(['read']); });

    expect(root().logs).toEqual({ '2026-01-20': ['gym'], '2026-01-21': ['gym'], '2026-02-03': ['gym'] });
    expect(Object.keys(files)).toEqual(before);
    expect(files[`${BASE}/logs/2026-01-21`].loggedSubActivityIds).toEqual(['gym', 'read']);
  });

  it('leaves the copies unread for an account that has logs', async () => {
    files[BASE].logs = { '2026-01-05': ['read'] };
    await open();

    expect(api().logs).toEqual({ '2026-01-05': ['read'] });
    expect(firestore.getDocs).not.toHaveBeenCalled();
    expect(root().logs).toEqual({ '2026-01-05': ['read'] });
  });

  it.each([
    ['cannot be read', () => firestore.getDocs.mockRejectedValue(new Error('unavailable'))],
    ['come from the cache', () => { cached = true; }]
  ])('moves nothing when the copies %s', async (_name, breakIt) => {
    breakIt();
    const before = JSON.stringify(files);
    await open('error');
    expect(firestore.runTransaction).not.toHaveBeenCalled();
    expect(JSON.stringify(files)).toBe(before);
  });

  it('works on when the move fails, and the next save finishes it', async () => {
    firestore.runTransaction.mockRejectedValue(new Error('aborted'));
    await open();
    expect(api().logs).toEqual(COPIES);
    expect(root().logsMigratedAt).toBeUndefined();

    await act(async () => { await api().toggleActivityLog('gym', '2026-01-20'); });
    expect(root()).toMatchObject({ logs: { '2026-01-21': ['gym', 'read'] }, logsMigratedAt: expect.any(Number) });
  });

  it('keeps logs that another device saved during the move', async () => {
    firestore.runTransaction.mockImplementation(async (_db, run) => {
      set({ path: BASE }, { logs: { '2026-03-01': ['run'] } });
      return run({ get: async ref => doc(ref.path), set });
    });
    await open();
    expect(root()).toMatchObject({ logs: { '2026-03-01': ['run'] }, logsMigratedAt: expect.any(Number) });
  });
});
