import { addDays, daysBetween, formatLocalDateStr, parseLocalDateStr } from './date';

export const REPEATS = {
  daily: { label: 'Every day', days: 1 },
  weekly: { label: 'Every week', days: 7 },
  monthly: { label: 'Every month' }
};

/** A valid stored repeat, or null. `monthDay` keeps the chosen day through shorter months. */
export function sanitizeRepeat(raw, date) {
  if (!raw || !Object.hasOwn(REPEATS, raw.type)) return null;
  if (raw.type !== 'monthly') return { type: raw.type };
  const monthDay = Number.isInteger(raw.monthDay) && raw.monthDay >= 1 && raw.monthDay <= 31
    ? raw.monthDay
    : parseLocalDateStr(date)?.getDate() || 1;
  return { type: 'monthly', monthDay };
}

export const reminderTime = ({ date, time }) => new Date(`${date}T${time}`);

/** The date of the first occurrence after this one that is still to come, however many were missed. */
export function nextReminderDate({ date, time, repeat }, now = new Date()) {
  const isAhead = (day) => reminderTime({ date: day, time }) > now;
  const missedDays = daysBetween(date, formatLocalDateStr(now));

  if (repeat.type === 'monthly') {
    const start = parseLocalDateStr(date);
    const inMonth = (months) => {
      const lastDay = new Date(start.getFullYear(), start.getMonth() + months + 1, 0).getDate();
      return formatLocalDateStr(new Date(start.getFullYear(), start.getMonth() + months, Math.min(repeat.monthDay, lastDay)));
    };
    // 31 days to a month at most, so this starts at or before the answer
    let months = Math.max(1, Math.floor(missedDays / 31));
    while (!isAhead(inMonth(months))) months += 1;
    return inMonth(months);
  }

  const { days } = REPEATS[repeat.type];
  const next = addDays(date, days * Math.max(1, Math.ceil(missedDays / days)));
  return isAhead(next) ? next : addDays(next, days);
}
