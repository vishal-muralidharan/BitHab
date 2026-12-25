import { describe, it, expect, afterEach, vi } from 'vitest';
import { addDays, daysBetween } from '../../src/utils/date';
import { endingSchedules, extendOngoingPattern, generatePatternDates, planPatternChange } from '../../src/utils/schedule';

const TODAY = '2026-06-10';
const daily = { type: 'interval', everyDays: 1, startDate: '2026-06-01', ongoing: true };
const every3 = { ...daily, everyDays: 3 };
const all = () => true;

afterEach(() => vi.unstubAllEnvs());

describe('extendOngoingPattern', () => {
  it('extends below 30 days left, not at 30', () => {
    expect(extendOngoingPattern({ ...daily, endDate: addDays(TODAY, 30) }, TODAY)).toBeNull();

    const { endDate, dates } = extendOngoingPattern({ ...daily, endDate: addDays(TODAY, 29) }, TODAY);
    expect(endDate).toBe(addDays(TODAY, 60));
    // Only days after the old end, so a removed day before it is not brought back
    expect([dates[0], dates.at(-1), dates.length]).toEqual([addDays(TODAY, 30), addDays(TODAY, 60), 31]);
  });

  it('has nothing to add a second time, and never touches a pattern with an end date', () => {
    const { endDate } = extendOngoingPattern({ ...daily, endDate: TODAY }, TODAY);
    expect(extendOngoingPattern({ ...daily, endDate }, TODAY)).toBeNull();
    expect(extendOngoingPattern({ ...daily, ongoing: false, endDate: TODAY }, TODAY)).toBeNull();
  });

  it.each(['America/New_York', 'Asia/Kolkata', 'Europe/London'])('keeps the rhythm across clock changes and the 731-day limit in %s', (zone) => {
    vi.stubEnv('TZ', zone);
    const start = addDays(TODAY, -900);
    const { endDate, dates } = extendOngoingPattern({ ...every3, startDate: start, endDate: addDays(TODAY, -100) }, TODAY);

    expect(endDate).toBe(addDays(TODAY, 60));
    expect(dates.every(d => daysBetween(start, d) % 3 === 0)).toBe(true);
    // From 99 days ago to 60 days ahead
    expect(dates).toHaveLength(54);
    expect(dates.every((d, i) => i === 0 || daysBetween(dates[i - 1], d) === 3)).toBe(true);
  });

  it('catches up in steps after more than two years away', () => {
    let pattern = { ...daily, startDate: addDays(TODAY, -2000), endDate: addDays(TODAY, -1500) };
    const added = [];
    let steps = 0;
    for (let next = extendOngoingPattern(pattern, TODAY); next; next = extendOngoingPattern(pattern, TODAY)) {
      added.push(...next.dates);
      pattern = { ...pattern, endDate: next.endDate };
      steps += 1;
    }
    expect(steps).toBeLessThan(5);
    expect(pattern.endDate).toBe(addDays(TODAY, 60));
    expect(added).toHaveLength(1560);
    expect(new Set(added).size).toBe(1560);
  });
});

describe('planPatternChange', () => {
  it('fills a new ongoing pattern 60 days ahead, also when it starts later', () => {
    const now = planPatternChange({ next: { ...daily, startDate: TODAY, endDate: '' }, scheduled: all, todayStr: TODAY });
    expect(now.pattern).toMatchObject({ ongoing: true, startDate: TODAY, endDate: addDays(TODAY, 60) });
    expect(now.add).toHaveLength(61);

    const later = planPatternChange({ next: { ...daily, startDate: addDays(TODAY, 100) }, scheduled: all, todayStr: TODAY });
    expect(later.pattern.endDate).toBe(addDays(TODAY, 160));
  });

  it('keeps removed days removed and the past as it is when "no end date" is ticked', () => {
    const previous = { ...daily, ongoing: false, endDate: addDays(TODAY, 5) };
    const removed = addDays(TODAY, 2);
    const plan = planPatternChange({ previous, next: { ...previous, ongoing: true }, scheduled: d => d !== removed, todayStr: TODAY });

    expect(plan.add).not.toContain(removed);
    expect(plan.add.every(d => d >= TODAY)).toBe(true);
    expect(plan.add).toContain(addDays(TODAY, 6));
    expect(plan.remove).toEqual([]);
  });

  it('changes an ongoing pattern from today on only', () => {
    const previous = { type: 'weekly', weekdays: [1], startDate: '2024-01-01', endDate: addDays(TODAY, 40), ongoing: true };
    const plan = planPatternChange({ previous, next: { ...previous, weekdays: [2] }, scheduled: all, todayStr: TODAY });

    expect(plan.add[0] >= TODAY && plan.remove[0] >= TODAY).toBe(true);
    expect(plan.remove).toEqual(generatePatternDates(previous, TODAY));
    expect(plan.pattern.startDate).toBe('2026-06-16');
  });

  it('keeps the coming days when an old ongoing pattern gets an end date', () => {
    const start = addDays(TODAY, -899);
    const previous = { ...every3, startDate: start, endDate: addDays(TODAY, 45) };
    const plan = planPatternChange({ previous, next: { ...previous, ongoing: false, endDate: addDays(TODAY, 20) }, scheduled: all, todayStr: TODAY });

    expect(plan.pattern).toMatchObject({ ongoing: false, endDate: addDays(TODAY, 20) });
    expect(daysBetween(start, plan.pattern.startDate) % 3).toBe(0);
    // Reading the stored pattern again gives the same days, so later changes work as for any other pattern
    expect(generatePatternDates(plan.pattern)).toEqual(plan.add);
    expect(plan.add).toHaveLength(7);
    expect(plan.remove.every(d => d > addDays(TODAY, 20))).toBe(true);
  });

  it('stops an ongoing pattern whose end date is set in the past', () => {
    const previous = { ...daily, endDate: addDays(TODAY, 45) };
    const plan = planPatternChange({ previous, next: { ...previous, ongoing: false, endDate: addDays(TODAY, -2) }, scheduled: all, todayStr: TODAY });
    expect(plan.add).toEqual([]);
    expect(plan.remove).toHaveLength(46);
    expect(plan.pattern.startDate <= plan.pattern.endDate).toBe(true);
  });
});

describe('endingSchedules', () => {
  it('lists schedules with 0 to 7 days left, the first one first', () => {
    const activities = [
      { id: 'a', name: 'Gym', subActivities: [{ id: 'a1', name: 'Legs' }] },
      { id: 'b', name: 'Read' }, { id: 'c', name: 'Walk' }, { id: 'd', name: 'Run' }
    ];
    const until = (days, ongoing = false) => ({ endDate: addDays(TODAY, days), ongoing });
    const patterns = { a: until(7), a1: until(0, true), b: until(8), c: until(-1), gone: until(1) };

    expect(endingSchedules(patterns, activities, TODAY).map(e => [e.name, e.activityId, e.subActivityId, e.ongoing])).toEqual([
      ['Gym — Legs', 'a', 'a1', true],
      ['Gym', 'a', null, false]
    ]);
  });
});
