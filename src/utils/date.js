/**
 * Formats a Date instance into local YYYY-MM-DD without UTC offset drift.
 */
export function formatLocalDateStr(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** The local Date for a YYYY-MM-DD string, or null when it is not a real calendar day. */
export function parseLocalDateStr(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(n => Number.isNaN(n))) return null;
  const [year, month, day] = parts;
  const parsed = new Date(year, month - 1, day);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

/** A day of the month with its English suffix: 1st, 2nd, 3rd, 4th, ..., 11th, ..., 21st. */
export function formatOrdinalDay(day) {
  if (day > 3 && day < 21) return `${day}th`;
  switch (day % 10) {
    case 1: return `${day}st`;
    case 2: return `${day}nd`;
    case 3: return `${day}rd`;
    default: return `${day}th`;
  }
}

/** The next full hour as HH:MM. From 23:00 on that would be tomorrow, so it is the last minute of today instead. */
export function nextTimeToday(now = new Date()) {
  const nextHour = now.getHours() + 1;
  return nextHour > 23 ? '23:59' : `${String(nextHour).padStart(2, '0')}:00`;
}

/** When a reminder is due, such as "Today at 09:00 AM". Falls back to the stored strings. */
export function formatReminderWhen(dateStr, timeStr, now = new Date()) {
  try {
    const reminderDate = new Date(`${dateStr}T${timeStr}`);
    if (isNaN(reminderDate.getTime())) return `${dateStr} ${timeStr}`;

    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const reminderDay = new Date(reminderDate.getFullYear(), reminderDate.getMonth(), reminderDate.getDate());

    let dStr;
    if (reminderDay.getTime() === today.getTime()) {
      dStr = 'Today';
    } else if (reminderDay.getTime() === tomorrow.getTime()) {
      dStr = 'Tomorrow';
    } else {
      dStr = reminderDate.toLocaleDateString();
    }

    const tStr = reminderDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `${dStr} at ${tStr}`;
  } catch {
    return `${dateStr} at ${timeStr}`;
  }
}
