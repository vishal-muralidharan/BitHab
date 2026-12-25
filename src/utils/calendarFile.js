import { nextReminderDate, reminderTime } from './reminders';

const MAX_LINE_BYTES = 75;
const encoder = new TextEncoder();

// The characters with a meaning in the format, then what no calendar text may hold
const escapeText = (text) => text
  .replace(/\\/g, '\\\\')
  .replace(/([;,])/g, '\\$1')
  .replace(/\r\n|\r|\n/g, '\\n')
  // eslint-disable-next-line no-control-regex -- control characters are what has to go
  .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');

/** A line longer than 75 bytes goes on in the next one, after a space, and never in the middle of a character. */
function fold(line) {
  const parts = [''];
  let bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > MAX_LINE_BYTES) {
      parts.push('');
      bytes = 1;
    }
    parts[parts.length - 1] += character;
    bytes += size;
  }
  return parts.join('\r\n ');
}

function repeatRule({ type, monthDay }) {
  if (type === 'daily') return 'FREQ=DAILY';
  if (type === 'weekly') return 'FREQ=WEEKLY';
  if (monthDay <= 28) return `FREQ=MONTHLY;BYMONTHDAY=${monthDay}`;
  // The last of these days that the month has. BYMONTHDAY=31 alone would leave out the shorter months
  const days = Array.from({ length: monthDay - 27 }, (_, i) => 28 + i);
  return `FREQ=MONTHLY;BYMONTHDAY=${days.join(',')};BYSETPOS=-1`;
}

/** A one-off in the past has nothing left to put in a calendar. */
export const canExport = (reminder, now = new Date()) => (
  !reminder.completed && (Boolean(reminder.repeat) || reminderTime(reminder) > now)
);

/** An iCalendar file with the reminder as an event that has an alert. The time has no zone: it is the local time anywhere. */
export function reminderToCalendar(reminder, now = new Date()) {
  const isPast = reminderTime(reminder) <= now;
  const date = isPast ? nextReminderDate(reminder, now) : reminder.date;
  const summary = escapeText(reminder.text);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BitHab//Reminders//EN',
    'BEGIN:VEVENT',
    `UID:${escapeText(reminder.id)}@bithab`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART:${date.replaceAll('-', '')}T${reminder.time.slice(0, 5).replace(':', '')}00`,
    'DURATION:PT15M',
    ...(reminder.repeat ? [`RRULE:${repeatRule(reminder.repeat)}`] : []),
    `SUMMARY:${summary}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    ''
  ].map(fold).join('\r\n');
}
