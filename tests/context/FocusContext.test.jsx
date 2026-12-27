import { useEffect } from 'react';
import { render, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as firebaseAuth from '../../src/api/auth';
import { getDoc, setDoc, addDoc, onSnapshot } from '../../src/api/documents';
import { AuthProvider } from '../../src/context/AuthContext';
import { FocusProvider, useFocus } from '../../src/context/FocusContext';

const stored = {
  subjects: ['Maths', 'Physics'],
  tasks: ['Read', 'Write'],
  completedTasks: { Read: true },
  targetDuration: 40
};
// Also answers the consent read of AuthProvider
const snapshot = (focusData) => ({ exists: () => true, data: () => ({ agreed_to_terms: true, focusData }) });

let focus;
function Probe() {
  const value = useFocus();
  useEffect(() => { focus = value; });
  return null;
}

async function renderProvider() {
  render(
    <AuthProvider>
      <FocusProvider>
        <Probe />
      </FocusProvider>
    </AuthProvider>
  );
  await act(async () => {});
}

const focusWrites = () => setDoc.mock.calls.filter(([, data]) => data && data.focusData);

describe('FocusContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getDoc.mockReset().mockImplementation(() => Promise.resolve(snapshot(stored)));
    setDoc.mockReset().mockResolvedValue(undefined);
    addDoc.mockReset().mockResolvedValue({ id: 'session-1' });
    onSnapshot.mockReset().mockImplementation(() => vi.fn());
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('reads the stored data and follows later changes', async () => {
    let push;
    onSnapshot.mockImplementation((ref, next) => { push = next; return vi.fn(); });
    await renderProvider();

    expect(focus.status).toBe('ready');
    expect(focus).toMatchObject(stored);

    await act(async () => { push(snapshot({ ...stored, subjects: ['History'] })); });
    expect(focus.subjects).toEqual(['History']);
  });

  it('does not write the lists when the read failed, and reads again on retry', async () => {
    getDoc
      .mockImplementationOnce(() => Promise.resolve(snapshot(stored)))
      .mockImplementationOnce(() => Promise.reject(new Error('offline')));
    await renderProvider();
    expect(focus.status).toBe('error');

    await act(() => focus.saveLists(() => ({ subjects: ['Only this'] })));
    expect(focusWrites()).toHaveLength(0);

    // Only the target is written, merged into the stored map
    await act(() => focus.saveTargetDuration(50));
    expect(focusWrites()).toEqual([[expect.anything(), { focusData: { targetDuration: 50 } }, { merge: true }]]);

    await act(async () => { focus.retry(); });
    expect(focus.status).toBe('ready');
    expect(focus.subjects).toEqual(stored.subjects);
  });

  it('refuses a list change while the first read is still running', async () => {
    getDoc
      .mockImplementationOnce(() => Promise.resolve(snapshot(stored)))
      .mockImplementationOnce(() => new Promise(() => {}));
    await renderProvider();
    expect(focus.status).toBe('loading');

    await expect(focus.saveLists(() => ({ subjects: ['Too early'] }))).rejects.toThrow('still loading');

    expect(focusWrites()).toHaveLength(0);
    expect(focus.subjects).toEqual([]);
  });

  it('replaces the whole map on save, and keeps a new target in later saves', async () => {
    await renderProvider();

    await act(() => focus.saveTargetDuration(55));
    await act(() => focus.saveLists(prev => ({ tasks: [...prev.tasks, 'Review'] })));

    const writes = focusWrites();
    expect(writes).toHaveLength(2);
    writes.forEach(([, , options]) => expect(options).toEqual({ mergeFields: ['focusData'] }));
    expect(writes[1][1].focusData).toEqual({
      ...stored,
      tasks: ['Read', 'Write', 'Review'],
      targetDuration: 55,
      lastUpdated: expect.any(Number)
    });
  });

  it('leaves targetDuration out when none is stored', async () => {
    getDoc.mockImplementation(() => Promise.resolve(snapshot(undefined)));
    await renderProvider();

    await act(() => focus.saveLists(() => ({ subjects: ['Art'] })));

    expect(focusWrites()[0][1].focusData).not.toHaveProperty('targetDuration');
  });

  it('rolls a failed change back and rejects', async () => {
    await renderProvider();
    setDoc.mockRejectedValueOnce(new Error('denied'));

    let failure;
    await act(async () => {
      await focus.saveLists(() => ({ subjects: [] })).catch((err) => { failure = err; });
    });

    expect(failure.message).toBe('denied');
    expect(focus.subjects).toEqual(stored.subjects);
  });

  it('writes a session with the stored field names', async () => {
    await renderProvider();
    const endedAtMs = Date.parse('2026-12-20T10:30:00Z');

    await act(() => focus.recordSession({ durationMs: 30 * 60000, endedAtMs, targetMinutes: 25 }));

    const [ref, session] = addDoc.mock.calls[0];
    expect(ref.path).toBe('users/test-user-123/focusSessions');
    expect(session).toEqual({
      userId: 'test-user-123',
      startTime: '2026-12-20T10:00:00.000Z',
      endTime: '2026-12-20T10:30:00.000Z',
      duration: 30,
      subject: 'Maths',
      goalId: 'Write',
      deep: true,
      targetDuration: 25,
      completed: true,
      date: '2026-12-20',
      createdAt: expect.any(String)
    });
  });

  it('saves a session under the picked subject, and under the first one when the pick is gone', async () => {
    getDoc.mockImplementation(() => Promise.resolve(snapshot({ ...stored, subjects: ['Maths', 'Art'] })));
    let emit;
    onSnapshot.mockImplementation((ref, next) => { emit = next; return vi.fn(); });
    await renderProvider();
    const record = () => act(() => focus.recordSession({ durationMs: 60000, endedAtMs: Date.now(), targetMinutes: 25 }));

    await act(async () => { focus.setSelectedSubject('Art'); });
    expect(focus.sessionSubject).toBe('Art');
    await record();

    // Another device deletes the picked subject
    await act(async () => { emit(snapshot({ ...stored, subjects: ['Maths'] })); });
    expect(focus.sessionSubject).toBe('Maths');
    await record();

    await act(async () => { emit(snapshot({ ...stored, subjects: [] })); });
    expect(focus.sessionSubject).toBeNull();
    await record();

    expect(addDoc.mock.calls.map(([, session]) => session.subject)).toEqual(['Art', 'Maths', null]);
  });

  it('passes a failed session write on to the caller', async () => {
    await renderProvider();
    addDoc.mockRejectedValueOnce(new Error('write failed'));

    await expect(focus.recordSession({ durationMs: 60000, endedAtMs: Date.now(), targetMinutes: 25 }))
      .rejects.toThrow('write failed');
  });

  it('clears the data and the picked subject on sign-out', async () => {
    let authChanged;
    vi.spyOn(firebaseAuth, 'onAuthStateChanged').mockImplementationOnce((auth, cb) => {
      authChanged = cb;
      cb({ uid: 'test-user-123', email: 'test@bithab.local' });
      return vi.fn();
    });
    await renderProvider();
    await act(async () => { focus.setSelectedSubject('Maths'); });
    expect(focus.selectedSubject).toBe('Maths');

    await act(async () => { await authChanged(null); });

    expect(focus).toMatchObject({ subjects: [], tasks: [], completedTasks: {}, targetDuration: null, selectedSubject: '', status: 'loading' });
  });

  it.each([
    ['Asia/Kolkata', 0, 30],
    ['America/Los_Angeles', 23, 30]
  ])('stores a session under the local day in %s', async (zone, hour, minute) => {
    vi.stubEnv('TZ', zone);
    await renderProvider();

    const endedAtMs = new Date(2026, 0, 14, hour, minute).getTime();
    await act(() => focus.recordSession({ durationMs: 30 * 60000, endedAtMs, targetMinutes: 25 }));

    expect(addDoc.mock.calls[0][1].date).toBe('2026-01-14');
    vi.unstubAllEnvs();
  });
});
