import { describe, it, expect } from 'vitest';
import {
  sanitizeDateMap, sanitizePatternEntry, sanitizePatternsMap, generatePatternDates, MAX_PATTERN_DAYS, computeActivityProgress
} from '../../src/utils/schedule';

describe('schedule helpers', () => {
  it('drops broken dates and repeated or empty ids', () => {
    expect(sanitizeDateMap({ '2026-01-05': ['a', 'a', '', 3], '2026-01-06': [], '2026-01-07': 'x' })).toEqual({ '2026-01-05': ['a'] });
    expect(sanitizeDateMap(['a'])).toEqual({});
  });

  it('rejects a pattern entry that is not an object', () => {
    expect(sanitizePatternEntry(null)).toBeNull();
    expect(sanitizePatternsMap(undefined)).toEqual({});
  });

  it('expands a weekly pattern to the matching days only', () => {
    const dates = generatePatternDates({ type: 'weekly', startDate: '2026-01-05', endDate: '2026-01-18', weekdays: [1] });
    expect(dates).toEqual(['2026-01-05', '2026-01-12']);
  });

  it('stops expanding after the day limit', () => {
    const dates = generatePatternDates({ type: 'weekly', startDate: '2026-01-05', endDate: '2040-01-05', weekdays: [0, 1, 2, 3, 4, 5, 6] });
    expect(dates.length).toBeLessThanOrEqual(MAX_PATTERN_DAYS + 1);
  });

  it('counts logged days without a schedule, and leaves them out of the rate', () => {
    const progress = computeActivityProgress({
      activity: { id: 'a', subActivities: [{ id: 'a1' }] },
      schedules: { '2026-01-05': ['a'], '2026-01-06': ['a'] },
      logs: { '2026-01-05': ['a', 'a1'], '2026-01-07': ['a1'], '2026-01-08': ['a'], '2026-01-09': ['other'] },
      todayStr: '2026-01-10'
    });
    expect(progress).toMatchObject({ totalLogged: 3, totalCompleted: 1, evaluatedCount: 2, completionRate: 50 });
  });

  it('counts the days of an activity that was never scheduled', () => {
    const progress = computeActivityProgress({ activity: { id: 'a' }, logs: { '2026-01-05': ['a'], '2026-01-06': ['a'] } });
    expect(progress).toMatchObject({ totalLogged: 2, totalScheduled: 0, evaluatedCount: 0, completionRate: 0 });
  });

  it('does not count future or skipped days against progress', () => {
    const progress = computeActivityProgress({
      activity: { id: 'a' },
      schedules: { '2026-01-05': ['a'], '2026-01-06': ['a'], '2026-02-01': ['a'] },
      logs: { '2026-01-05': ['a'] },
      skipped: { '2026-01-06': ['a'] },
      todayStr: '2026-01-10'
    });
    expect(progress).toMatchObject({ totalScheduled: 3, totalCompleted: 1, totalSkipped: 1, totalMissed: 0, completionRate: 100 });
  });
});
