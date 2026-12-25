import { describe, it, expect, afterEach, vi } from 'vitest';
import { addDays } from '../../src/utils/date';
import { habitTargets } from '../../src/utils/schedule';
import { habitHistory, yearWeeks } from '../../src/utils/streaks';

const TODAY = '2026-06-10'; // Wednesday
const GYM = { id: 'gym', childIds: ['legs'] };
const on = (days, id = 'gym') => Object.fromEntries(days.map(day => [day, [id]]));
const ago = (...counts) => counts.map(n => addDays(TODAY, -n));
const history = (more) => habitHistory({ target: GYM, todayStr: TODAY, ...more });

afterEach(() => vi.unstubAllEnvs());

describe('streak of a scheduled habit', () => {
  it('counts scheduled days done in a row, over the days between them', () => {
    const schedules = on([...ago(9, 7, 5, 2), addDays(TODAY, 2)]);
    expect(history({ schedules, logs: on(ago(9, 7, 5, 2)) })).toMatchObject({ current: 4, best: 4 });
  });

  it('is broken by a missed past day and not by a skipped one', () => {
    const schedules = on(ago(8, 6, 4, 2, 0));
    const logs = on(ago(8, 6, 2));
    expect(history({ schedules, logs })).toMatchObject({ current: 1, best: 2 });
    expect(history({ schedules, logs, skipped: on(ago(4)) })).toMatchObject({ current: 3, best: 3 });
  });

  it('is not broken by today, and grows once today is done', () => {
    const schedules = on(ago(4, 2, 0));
    expect(history({ schedules, logs: on(ago(4, 2)) }).current).toBe(2);
    expect(history({ schedules, logs: on(ago(4, 2, 0)) }).current).toBe(3);
  });

  it('adds an extra log to the total and not to the streak', () => {
    const schedules = on(ago(4, 2, 0));
    expect(history({ schedules, logs: on(ago(4, 3, 2, 1)) })).toMatchObject({ current: 2, best: 2, total: 4 });
  });

  it('counts every day again before the schedule began and after it ended', () => {
    const schedules = on(ago(8, 6));
    expect(history({ schedules, logs: on(ago(10, 9, 8, 6, 5, 4, 3, 2, 1)) }).current).toBe(9);
    // Long after the schedule ended, an old streak is not shown as a current one
    expect(history({ schedules, logs: on(ago(8, 6)) })).toMatchObject({ current: 0, best: 2 });
  });

  it('does not count days that are still to come', () => {
    const schedules = on([TODAY, addDays(TODAY, 1), addDays(TODAY, 2)]);
    expect(history({ schedules, logs: on([addDays(TODAY, 1)]) })).toMatchObject({ current: 0, best: 0 });
  });
});

describe('streak of a habit without a schedule', () => {
  it('counts calendar days in a row', () => {
    expect(history({ logs: on(ago(9, 8, 7, 6, 3, 2, 1)) })).toMatchObject({ current: 3, best: 4, total: 7 });
    expect(history({ logs: on(ago(3, 2)) }).current).toBe(0);
    expect(history({})).toMatchObject({ current: 0, best: 0, total: 0, rate: null });
  });

  it('counts a sub-activity for the parent, once a day', () => {
    const logs = { ...on(ago(2), 'legs'), [ago(1)[0]]: ['gym', 'legs'], [TODAY]: ['legs'] };
    expect(history({ logs })).toMatchObject({ current: 3, total: 3 });
    expect(history({ target: { id: 'legs', childIds: [] }, logs })).toMatchObject({ current: 3 });
    expect(history({ target: { id: 'other', childIds: [] }, logs }).total).toBe(0);
  });

  it.each(['America/New_York', 'Europe/London', 'Asia/Kolkata', 'Australia/Lord_Howe'])('is right over a year with a leap day, month ends and clock changes in %s', (zone) => {
    vi.stubEnv('TZ', zone);
    const todayStr = '2024-12-31';
    const days = Array.from({ length: 366 }, (_, i) => addDays(todayStr, -i));
    expect(days.at(-1)).toBe('2024-01-01');
    expect(history({ logs: on(days), todayStr })).toMatchObject({ current: 366, best: 366, rate: 100 });
    expect(history({ logs: on(days.filter(d => d !== '2024-02-29')), todayStr }).current).toBe(306);
  });

  it('ignores a stored key that is not a day', () => {
    expect(history({ logs: { ...on(ago(1)), nonsense: ['gym'], '2026-02-31': ['gym'] } })).toMatchObject({ current: 1, total: 1 });
  });
});

describe('30-day rate', () => {
  it('leaves out skipped days, unscheduled days and today until it is done', () => {
    const schedules = on(ago(40, 8, 6, 4, 2, 0));
    const skipped = on(ago(6));
    expect(history({ schedules, skipped, logs: on(ago(8, 4, 3)) }).rate).toBe(67);
    expect(history({ schedules, skipped, logs: on(ago(8, 4, 0)) }).rate).toBe(75);
  });

  it('starts with the first day of a new habit, and covers 30 days of an older one', () => {
    expect(history({ logs: on(ago(3, 2)) }).rate).toBe(67);
    expect(history({ logs: on(ago(100, 29)) }).rate).toBe(3);
    expect(history({ logs: on(ago(100, 30)) }).rate).toBe(0);
  });
});

it('tells the state of each day', () => {
  const { stateOf } = history({ schedules: on(ago(4, 3, 2, 0)), logs: on(ago(4, 1)), skipped: on(ago(3)) });
  expect(ago(4, 3, 2, 1, 0, 9).map(stateOf)).toEqual(['done', 'skipped', 'missed', 'done', 'planned', 'none']);
});

it('lists 53 weeks from Sunday, up to today', () => {
  const weeks = yearWeeks(TODAY);
  expect(weeks).toHaveLength(53);
  expect(weeks[52]).toEqual(['2026-06-07', '2026-06-08', '2026-06-09', TODAY, null, null, null]);
  expect(weeks[0][0]).toBe('2025-06-08');
});

it('lists each activity and its sub-activities', () => {
  const targets = habitTargets([{ id: 'gym', name: 'Gym', subActivities: [{ id: 'legs', name: 'Legs' }] }, { id: 'read', name: 'Read' }]);
  expect(targets.map(t => [t.id, t.name, t.childIds])).toEqual([['gym', 'Gym', ['legs']], ['legs', 'Gym — Legs', []], ['read', 'Read', []]]);
});
