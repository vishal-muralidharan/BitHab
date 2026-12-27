import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';
import { ScheduleProvider, useSchedule } from '../../src/context/ScheduleContext';
import { AuthProvider } from '../../src/context/AuthContext';
import { addDays, formatLocalDateStr } from '../../src/utils/date';

const wrapper = ({ children }) => <AuthProvider><ScheduleProvider>{children}</ScheduleProvider></AuthProvider>;
const TODAY = formatLocalDateStr();
const day = (n) => addDays(TODAY, n);
const pattern = (more) => ({ type: 'interval', everyDays: 1, weekdays: [], monthDays: [], startDate: day(-40), endDate: day(10), ongoing: true, updatedAt: 1, ...more });
let hook;
let emit;
let server;
let sent;
const api = () => hook.result.current;
const push = (metadata) => act(async () => emit({ exists: () => true, data: () => structuredClone(server), metadata }));

async function open() {
  hook = renderHook(() => useSchedule(), { wrapper });
  await act(async () => {});
}

describe('ongoing schedules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    server = {
      agreed_to_terms: true,
      schedules: { [day(5)]: ['other'], [day(11)]: ['other'] },
      logs: { [day(-1)]: ['gym'] },
      schedulePatterns: { gym: pattern() }
    };
    sent = [];
    firestore.getDoc.mockImplementation(async () => ({ exists: () => true, data: () => structuredClone(server) }));
    firestore.onSnapshot.mockImplementation((_ref, next) => { emit = next; return () => {}; });
    firestore.runTransaction.mockImplementation(async (_db, body) => body({
      get: async () => ({ exists: () => true, data: () => structuredClone(server) }),
      set: (_ref, payload, options) => {
        sent.push({ payload, options });
        Object.assign(server.schedules, payload.schedules);
        Object.entries(payload.schedulePatterns).forEach(([id, change]) => Object.assign(server.schedulePatterns[id], change));
      }
    }));
  });
  afterEach(() => {
    firestore.getDoc.mockImplementation(async () => ({ exists: () => false, data: () => ({ agreed_to_terms: true }) }));
    vi.restoreAllMocks();
  });

  it('merges in only new days, and never sends logs or skipped days', async () => {
    await open();
    await waitFor(() => expect(sent).toHaveLength(1));

    const [{ payload, options }] = sent;
    expect(options).toEqual({ merge: true });
    expect(Object.keys(payload).sort()).toEqual(['lastUpdated', 'schedulePatterns', 'schedules']);
    expect(Object.keys(payload.schedules).sort()).toEqual(Array.from({ length: 50 }, (_, i) => day(11 + i)).sort());
    expect(payload.schedules[day(11)]).toEqual(['other', 'gym']);
    expect(payload.schedulePatterns).toEqual({ gym: { endDate: day(60) } });

    // The listener brings the result, and nothing is due any more
    await push();
    expect(api().schedules[day(60)]).toEqual(['gym']);
    expect(api().patterns.gym.endDate).toBe(day(60));
    expect(sent).toHaveLength(1);
  });

  it('writes nothing when another device was first', async () => {
    const ahead = { ...server.schedulePatterns.gym, endDate: day(60) };
    firestore.getDoc.mockImplementation(async () => {
      const data = structuredClone(server);
      server.schedulePatterns.gym = ahead;
      return { exists: () => true, data: () => ({ ...data, schedulePatterns: { gym: pattern() } }) };
    });
    await open();
    await waitFor(() => expect(firestore.runTransaction).toHaveBeenCalled());
    expect(sent).toHaveLength(0);
  });

  it('writes nothing when the pattern was cleared or got an end date meanwhile', async () => {
    firestore.getDoc.mockImplementation(async () => ({ exists: () => true, data: () => ({ agreed_to_terms: true, logsMigratedAt: 1, schedulePatterns: { gym: pattern(), run: pattern() } }) }));
    server.schedulePatterns = { run: pattern({ ongoing: false }) };
    await open();
    await waitFor(() => expect(firestore.runTransaction).toHaveBeenCalled());
    expect(sent).toHaveLength(0);
  });

  it('does not extend before the stored data is read, nor from a cached copy', async () => {
    let answer;
    firestore.getDoc.mockImplementation(() => new Promise(resolve => { answer = resolve; }));
    await open();
    await push();
    expect(api().patterns.gym).toBeDefined();
    expect(firestore.runTransaction).not.toHaveBeenCalled();

    await act(async () => { answer({ exists: () => true, data: () => server, metadata: { fromCache: true } }); });
    expect(firestore.runTransaction).not.toHaveBeenCalled();
  });

  it('tries once when it fails, and again after the next change', async () => {
    firestore.runTransaction.mockRejectedValue(new Error('unavailable'));
    await open();
    await waitFor(() => expect(firestore.runTransaction).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(firestore.runTransaction).toHaveBeenCalledTimes(1);

    await act(async () => { await api().toggleActivityLog('gym', TODAY); });
    await waitFor(() => expect(firestore.runTransaction).toHaveBeenCalledTimes(2));
  });

  it('leaves patterns with an end date alone', async () => {
    server.schedulePatterns = { gym: pattern({ ongoing: undefined }) };
    await open();
    expect(api().patterns.gym).toMatchObject({ ongoing: false, endDate: day(10) });
    expect(firestore.runTransaction).not.toHaveBeenCalled();
  });

  it('clears coming days only, and keeps the past of an ongoing schedule', async () => {
    server.schedulePatterns.gym.endDate = day(60);
    server.schedules = { [day(-2)]: ['gym'], [day(0)]: ['gym'], [day(3)]: ['gym'] };
    server.logs = { [day(0)]: ['gym'] };
    await open();

    await act(async () => { await api().clearSchedulePattern('gym'); });

    expect(api().patterns.gym).toBeUndefined();
    expect(Object.keys(api().schedules).sort()).toEqual([day(-2), day(0)]);
  });

  it('turns an ongoing schedule off, and rolls back when that fails', async () => {
    server.schedulePatterns.gym.endDate = day(60);
    server.schedules = Object.fromEntries(Array.from({ length: 65 }, (_, i) => [day(i - 4), ['gym']]));
    await open();

    firestore.setDoc.mockRejectedValueOnce(new Error('denied'));
    const off = () => api().applySchedulePattern('gym', { ...api().patterns.gym, ongoing: false, endDate: day(5) });
    await act(async () => { await expect(off()).rejects.toThrow('denied'); });
    expect(api().patterns.gym).toMatchObject({ ongoing: true, endDate: day(60) });

    await act(async () => { await off(); });
    expect(api().patterns.gym).toMatchObject({ ongoing: false, startDate: TODAY, endDate: day(5) });
    expect(Object.keys(api().schedules).sort()).toEqual(Array.from({ length: 10 }, (_, i) => day(i - 4)).sort());
  });
});
