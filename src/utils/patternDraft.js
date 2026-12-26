import { formatLocalDateStr } from './date';

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** What the pattern dialog opens with: the saved pattern, or one that starts today. */
export function getDefaultPatternDraft(existingPattern, todayStr) {
  if (existingPattern) {
    return {
      type: existingPattern.type || 'weekly',
      weekdays: existingPattern.weekdays || [],
      monthDays: existingPattern.monthDays || [],
      everyDays: existingPattern.everyDays || 2,
      useLastDay: existingPattern.useLastDay === true,
      startDate: existingPattern.startDate || todayStr,
      endDate: existingPattern.endDate || todayStr,
      ongoing: existingPattern.ongoing === true
    };
  }
  const [y, m, d] = todayStr.split('-').map(Number);
  const end = new Date(y, m - 1, d + 60);
  return {
    type: 'weekly',
    weekdays: [new Date(y, m - 1, d).getDay()],
    monthDays: [d],
    everyDays: 2,
    useLastDay: true,
    startDate: todayStr,
    endDate: formatLocalDateStr(end),
    ongoing: false
  };
}

/** One line that says what a saved pattern does. */
export function formatPatternSummary(pattern) {
  if (!pattern) return '';
  const range = pattern.ongoing
    ? `from ${pattern.startDate}, no end date`
    : `${pattern.startDate} to ${pattern.endDate}`;
  if (pattern.type === 'weekly') {
    const names = (pattern.weekdays || []).map(idx => WEEKDAY_LABELS[idx]).filter(Boolean);
    return `Weekly (${names.join(', ') || 'none'}) · ${range}`;
  }
  if (pattern.type === 'monthly') {
    const days = (pattern.monthDays || []).join(', ');
    return `Monthly (days ${days || 'none'}) · ${range}`;
  }
  return `Every ${pattern.everyDays || 1} day(s) · ${range}`;
}
