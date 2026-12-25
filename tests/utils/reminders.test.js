import { describe, it, expect, afterEach, vi } from 'vitest';
import { nextReminderDate, sanitizeRepeat } from '../../src/utils/reminders';

const next = (type, date, now, monthDay, time = '09:00') => (
  nextReminderDate({ date, time, repeat: { type, monthDay } }, new Date(now))
);

afterEach(() => vi.unstubAllEnvs());

describe('nextReminderDate', () => {
  it('moves one step when it is done early or on time', () => {
    expect(next('daily', '2026-06-10', '2026-06-09T20:00')).toBe('2026-06-11');
    expect(next('daily', '2026-06-10', '2026-06-10T09:00')).toBe('2026-06-11');
    expect(next('weekly', '2026-06-10', '2026-06-10T12:00')).toBe('2026-06-17');
    expect(next('monthly', '2026-06-10', '2026-06-01T12:00', 10)).toBe('2026-07-10');
  });

  it('goes to the first time still to come after several were missed', () => {
    expect(next('daily', '2026-06-01', '2026-06-10T08:00')).toBe('2026-06-10');
    expect(next('daily', '2026-06-01', '2026-06-10T09:00')).toBe('2026-06-11');
    expect(next('weekly', '2026-06-01', '2026-06-22T08:59')).toBe('2026-06-22');
    expect(next('weekly', '2026-06-01', '2026-06-22T09:01')).toBe('2026-06-29');
    expect(next('weekly', '2026-06-01', '2026-06-24T09:01')).toBe('2026-06-29');
    expect(next('monthly', '2020-01-31', '2026-02-10T09:00', 31)).toBe('2026-02-28');
  });

  it('uses the last day of a shorter month, then returns to the 31st', () => {
    const seen = ['2027-12-31'];
    for (let i = 0; i < 5; i += 1) seen.push(next('monthly', seen.at(-1), `${seen.at(-1)}T10:00`, 31));
    expect(seen.slice(1)).toEqual(['2028-01-31', '2028-02-29', '2028-03-31', '2028-04-30', '2028-05-31']);
  });

  it('never skips an occurrence, whatever the gap', () => {
    for (let gap = 0; gap < 900; gap += 1) {
      const now = new Date(2026, 0, 31 + gap, 12);
      const [y, m, d] = next('monthly', '2026-01-31', now, 31).split('-').map(Number);
      expect(new Date(y, m - 1, d, 9) > now).toBe(true);
      // The one before it is over
      const lastDayBefore = new Date(y, m - 1, 0);
      expect(new Date(lastDayBefore.setHours(9)) <= now).toBe(true);
    }
  });

  it.each(['America/New_York', 'Europe/London'])('keeps the time of day over a clock change in %s', (zone) => {
    vi.stubEnv('TZ', zone);
    // 02:30 does not exist on 8 March 2026 in New York, nor 01:30 on 29 March in London
    const [day, after, time] = zone === 'Europe/London' ? ['2026-03-28', '2026-03-29', '01:30'] : ['2026-03-07', '2026-03-08', '02:30'];
    expect(next('daily', day, `${day}T12:00`, undefined, time)).toBe(after);
    expect(next('daily', after, `${after}T12:00`, undefined, time)).toBe(after.replace(/\d+$/, d => String(Number(d) + 1).padStart(2, '0')));
  });
});

it('drops a repeat it does not know, and finds a missing day of the month', () => {
  expect([undefined, null, {}, { type: '' }, { type: 'yearly' }, { type: 'toString' }, 'daily'].map(r => sanitizeRepeat(r, '2026-06-10'))).toEqual(Array(7).fill(null));
  expect(sanitizeRepeat({ type: 'weekly', monthDay: 3 }, '2026-06-10')).toEqual({ type: 'weekly' });
  expect(sanitizeRepeat({ type: 'monthly', monthDay: 99 }, '2026-06-10')).toEqual({ type: 'monthly', monthDay: 10 });
});
