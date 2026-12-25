import { describe, it, expect } from 'vitest';
import { canExport, reminderToCalendar } from '../../src/utils/calendarFile';
import { nextReminderDate } from '../../src/utils/reminders';

const NOW = new Date('2026-06-10T10:00:00Z');
const reminder = (more) => ({ id: 'reminder_1', text: 'Pay rent', date: '2026-07-01', time: '09:30', completed: false, ...more });
const file = (more) => reminderToCalendar(reminder(more), NOW);
const unfold = (text) => text.replaceAll('\r\n ', '');
const field = (text, name) => unfold(text).split('\r\n').find(line => line.startsWith(`${name}:`))?.slice(name.length + 1);

describe('reminderToCalendar', () => {
  it('has the text, the local time and an alert', () => {
    expect(file().split('\r\n')).toEqual([
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BitHab//Reminders//EN',
      'BEGIN:VEVENT', 'UID:reminder_1@bithab', 'DTSTAMP:20260610T100000Z', 'DTSTART:20260701T093000', 'DURATION:PT15M', 'SUMMARY:Pay rent',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Pay rent', 'TRIGGER:PT0S', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR', ''
    ]);
  });

  it('handles commas, semicolons, backslashes and line breaks', () => {
    expect(field(file({ text: 'Milk, eggs; C:\\new\r\nand\nmore\u0007' }), 'SUMMARY')).toBe('Milk\\, eggs\\; C:\\\\new\\nand\\nmore');
  });

  it('folds long text at 75 bytes, and never inside an emoji', () => {
    const text = `Call 👩‍👩‍👧 ünïcode 📅 `.repeat(30).trim();
    const out = file({ text });
    const encoder = new TextEncoder();
    expect(out.split('\r\n').every(line => encoder.encode(line).length <= 75)).toBe(true);
    expect(out).not.toMatch(/\uFFFD/);
    expect(new TextDecoder().decode(encoder.encode(out))).toBe(out);
    expect(field(out, 'SUMMARY')).toBe(text);
    expect(field(out, 'DESCRIPTION')).toBe(text);
  });

  it('carries repeats over', () => {
    const rule = (repeat, more) => field(file({ repeat, ...more }), 'RRULE');
    expect(rule(undefined)).toBeUndefined();
    expect(rule({ type: 'daily' })).toBe('FREQ=DAILY');
    expect(rule({ type: 'weekly' })).toBe('FREQ=WEEKLY');
    expect(rule({ type: 'monthly', monthDay: 15 })).toBe('FREQ=MONTHLY;BYMONTHDAY=15');
    expect(rule({ type: 'monthly', monthDay: 31 })).toBe('FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1');
  });

  it.each([28, 29, 30, 31])('means the same days as the app for a monthly one on the %ith', (monthDay) => {
    const rule = field(file({ repeat: { type: 'monthly', monthDay } }), 'RRULE');
    const days = rule.match(/BYMONTHDAY=([\d,]+)/)[1].split(',').map(Number);
    let date = `2027-01-${monthDay}`;
    for (let month = 1; month <= 26; month += 1) {
      date = nextReminderDate({ date, time: '09:30', repeat: { type: 'monthly', monthDay } }, new Date(`${date}T10:00`));
      const inMonth = new Date(2027, month + 1, 0).getDate();
      // BYSETPOS=-1: the last of the listed days that this month has
      expect(Number(date.slice(-2))).toBe(days.filter(d => d <= inMonth).at(-1));
    }
  });

  it('starts a repeating one that is overdue at its next time', () => {
    expect(field(file({ date: '2026-01-31', repeat: { type: 'monthly', monthDay: 31 } }), 'DTSTART')).toBe('20260630T093000');
  });

  it('leaves out one-offs that are past, and done ones', () => {
    expect(canExport(reminder(), NOW)).toBe(true);
    expect(canExport(reminder({ date: '2026-06-09' }), NOW)).toBe(false);
    expect(canExport(reminder({ completed: true }), NOW)).toBe(false);
    expect(canExport(reminder({ date: '2026-06-09', repeat: { type: 'daily' } }), NOW)).toBe(true);
  });
});
