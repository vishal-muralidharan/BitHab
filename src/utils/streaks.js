import { addDays, daysBetween, formatLocalDateStr, parseLocalDateStr } from './date';

export const RATE_DAYS = 30;
const YEAR_WEEKS = 53;

const daysWith = (map, ids) => new Set(
  Object.keys(map).filter(day => parseLocalDateStr(day) && map[day].some(id => ids.includes(id)))
);

/**
 * What the history page shows for one habit. `target` is an entry of habitTargets().
 *
 * From the first to the last scheduled day only the scheduled days count. Outside of that the habit had no schedule,
 * so every calendar day counts. A skipped day is left out, and so is today until it is done.
 */
export function habitHistory({ target, schedules = {}, logs = {}, skipped = {}, todayStr = formatLocalDateStr() }) {
  const scheduledDays = daysWith(schedules, [target.id]);
  const doneDays = daysWith(logs, [target.id, ...target.childIds]);
  const skippedDays = daysWith(skipped, [target.id]);

  const sortedSchedule = [...scheduledDays].sort();
  const firstScheduled = sortedSchedule[0];
  const lastScheduled = sortedSchedule.at(-1);
  const inSchedule = (day) => Boolean(firstScheduled) && day >= firstScheduled && day <= lastScheduled;
  const isDue = (day) => scheduledDays.has(day) || !inSchedule(day);

  const known = [...new Set([...scheduledDays, ...doneDays])].filter(day => day <= todayStr).sort();
  if (known.at(-1) !== todayStr) known.push(todayStr);

  let current = 0;
  let best = 0;
  known.forEach((day, i) => {
    const previous = known[i - 1];
    // The days in between are neither done nor scheduled, so they count only where there is no schedule
    for (let between = previous && addDays(previous, 1); current > 0 && between < day; between = addDays(between, 1)) {
      if (skippedDays.has(between)) continue;
      // Inside the schedule nothing else can break the streak before the next known day
      if (!isDue(between)) break;
      current = 0;
    }
    if (doneDays.has(day)) {
      if (isDue(day)) current += 1;
    } else if (day < todayStr && isDue(day) && !skippedDays.has(day)) {
      current = 0;
    }
    best = Math.max(best, current);
  });

  // The rate starts with the first day the habit was used, so that a new habit is not marked down
  let due = 0;
  let done = 0;
  for (let day = addDays(todayStr, 1 - RATE_DAYS); day <= todayStr; day = addDays(day, 1)) {
    if (day < known[0] || !isDue(day)) continue;
    if (doneDays.has(day)) {
      due += 1;
      done += 1;
    } else if (day < todayStr && !skippedDays.has(day)) {
      due += 1;
    }
  }

  const stateOf = (day) => {
    if (doneDays.has(day)) return 'done';
    if (skippedDays.has(day)) return 'skipped';
    if (scheduledDays.has(day)) return day < todayStr ? 'missed' : 'planned';
    return 'none';
  };

  return {
    current,
    best,
    total: doneDays.size,
    rate: due > 0 ? Math.round((done / due) * 100) : null,
    stateOf
  };
}

/** The last 53 weeks up to today, Sunday first. Days after today are null. */
export function yearWeeks(todayStr = formatLocalDateStr()) {
  const thisSunday = addDays(todayStr, -parseLocalDateStr(todayStr).getDay());
  const start = addDays(thisSunday, -7 * (YEAR_WEEKS - 1));
  return Array.from({ length: YEAR_WEEKS }, (_, week) => (
    Array.from({ length: 7 }, (_, weekday) => {
      const day = addDays(start, week * 7 + weekday);
      return daysBetween(day, todayStr) >= 0 ? day : null;
    })
  ));
}
