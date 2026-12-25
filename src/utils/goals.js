import { daysBetween, parseLocalDateStr } from './date';

const SOON_DAYS = 7;

const dateOf = (goal) => (parseLocalDateStr(goal.targetDate) ? goal.targetDate : null);

/** By target date, the earliest first. Goals without one come last, in the order they were added. */
export function sortByTargetDate(goals) {
  return [...goals].sort((a, b) => {
    const [first, second] = [dateOf(a), dateOf(b)];
    if (first === second) return 0;
    if (!first) return 1;
    if (!second) return -1;
    return first < second ? -1 : 1;
  });
}

/** What to say about the target date of a goal: { state: 'overdue' | 'soon' | 'later', text }, or null for nothing. */
export function goalDue(goal, today) {
  const date = dateOf(goal);
  if (!date || goal.completed) return null;

  const days = daysBetween(today, date);
  if (days === 0) return { state: 'soon', text: 'Due today' };
  if (days === 1) return { state: 'soon', text: 'Due tomorrow' };
  if (days > 1 && days <= SOON_DAYS) return { state: 'soon', text: `Due in ${days} days` };

  const shown = parseLocalDateStr(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return days < 0 ? { state: 'overdue', text: `Overdue: ${shown}` } : { state: 'later', text: `Due ${shown}` };
}
