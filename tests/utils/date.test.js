import { describe, it, expect } from 'vitest';
import { formatLocalDateStr, parseLocalDateStr, formatOrdinalDay, formatReminderWhen, nextTimeToday } from '../../src/utils/date';
import { formatLocalDateStr as fromSchedule } from '../../src/context/ScheduleContext';

describe('formatLocalDateStr', () => {
  it('uses the local calendar day, also at the edges of the day', () => {
    expect(formatLocalDateStr(new Date(2026, 0, 5, 0, 0))).toBe('2026-01-05');
    expect(formatLocalDateStr(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });

  it('rolls over at month end and on a leap day', () => {
    expect(formatLocalDateStr(new Date(2026, 1, 28 + 1))).toBe('2026-03-01');
    expect(formatLocalDateStr(new Date(2028, 1, 29))).toBe('2028-02-29');
  });

  it('is still exported by ScheduleContext', () => {
    expect(fromSchedule).toBe(formatLocalDateStr);
  });
});

describe('parseLocalDateStr', () => {
  it('reads a day back as local midnight', () => {
    expect(parseLocalDateStr('2028-02-29')).toEqual(new Date(2028, 1, 29));
  });

  it('refuses days that do not exist and non-dates', () => {
    for (const bad of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-01', 'soon', '', null, undefined]) {
      expect(parseLocalDateStr(bad)).toBeNull();
    }
  });
});

describe('formatOrdinalDay', () => {
  it('picks the English suffix for every day of a month', () => {
    const all = Array.from({ length: 31 }, (_, i) => formatOrdinalDay(i + 1));
    expect(all.filter(d => d.endsWith('st'))).toEqual(['1st', '21st', '31st']);
    expect(all.filter(d => d.endsWith('nd'))).toEqual(['2nd', '22nd']);
    expect(all.filter(d => d.endsWith('rd'))).toEqual(['3rd', '23rd']);
    expect(all[10]).toBe('11th');
    expect(all[12]).toBe('13th');
  });
});

describe('formatReminderWhen', () => {
  const now = new Date(2026, 0, 31, 12, 0);
  const time = (date) => date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  it('says Today and Tomorrow, across a month end', () => {
    expect(formatReminderWhen('2026-01-31', '09:00', now)).toBe(`Today at ${time(new Date(2026, 0, 31, 9, 0))}`);
    expect(formatReminderWhen('2026-02-01', '09:00', now)).toBe(`Tomorrow at ${time(new Date(2026, 1, 1, 9, 0))}`);
  });

  it('gives the date for other days', () => {
    const later = new Date(2026, 1, 2, 17, 30);
    expect(formatReminderWhen('2026-02-02', '17:30', now)).toBe(`${later.toLocaleDateString()} at ${time(later)}`);
  });

  it('shows the stored strings when they are not a date', () => {
    expect(formatReminderWhen('someday', 'noon', now)).toBe('someday noon');
  });
});

describe('nextTimeToday', () => {
  it.each([
    [0, 0, '01:00'],
    [9, 30, '10:00'],
    [22, 59, '23:00'],
    [23, 0, '23:59'],
    [23, 58, '23:59'],
  ])('is later today at %i:%i', (hour, minute, expected) => {
    expect(nextTimeToday(new Date(2026, 0, 5, hour, minute))).toBe(expected);
  });
});
