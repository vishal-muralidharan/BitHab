import { addDays, daysBetween, formatLocalDateStr, parseLocalDateStr } from './date';

export function sanitizeDateMap(rawMap) {
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return {};
  const cleaned = {};
  Object.entries(rawMap).forEach(([dateStr, ids]) => {
    if (!dateStr || !Array.isArray(ids)) return;
    const unique = Array.from(new Set(ids.filter(id => typeof id === 'string' && id.trim().length > 0)));
    if (unique.length > 0) {
      cleaned[dateStr] = unique;
    }
  });
  return cleaned;
}

export function sanitizePatternEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const validTypes = ['weekly', 'monthly', 'interval'];
  const type = validTypes.includes(raw.type) ? raw.type : 'weekly';
  const startDate = typeof raw.startDate === 'string' && parseLocalDateStr(raw.startDate) ? raw.startDate : formatLocalDateStr();
  const endDate = typeof raw.endDate === 'string' && parseLocalDateStr(raw.endDate) ? raw.endDate : startDate;
  const weekdays = Array.isArray(raw.weekdays)
    ? Array.from(new Set(raw.weekdays.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))).sort((a, b) => a - b)
    : [];
  const monthDays = Array.isArray(raw.monthDays)
    ? Array.from(new Set(raw.monthDays.filter(d => Number.isInteger(d) && d >= 1 && d <= 31))).sort((a, b) => a - b)
    : [];
  const everyDays = Number.isInteger(raw.everyDays) && raw.everyDays >= 1 ? raw.everyDays : Math.max(1, parseInt(raw.everyDays, 10) || 1);

  return {
    type,
    weekdays,
    monthDays,
    everyDays,
    // Monthly patterns: a day the month lacks falls on its last day. Patterns saved without the field keep
    // skipping it, so that editing or clearing them removes exactly the dates they added
    useLastDay: raw.useLastDay === true,
    startDate,
    endDate,
    // No end: endDate is then the day up to which the schedule is filled in, and it moves on by itself
    ongoing: raw.ongoing === true,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now()
  };
}

export function sanitizePatternsMap(rawPatterns) {
  if (!rawPatterns || typeof rawPatterns !== 'object' || Array.isArray(rawPatterns)) return {};
  const cleaned = {};
  Object.entries(rawPatterns).forEach(([targetId, pattern]) => {
    if (!targetId || typeof targetId !== 'string') return;
    const entry = sanitizePatternEntry(pattern);
    if (entry) cleaned[targetId] = entry;
  });
  return cleaned;
}

/** A pattern is expanded at most this many days past its start date. */
export const MAX_PATTERN_DAYS = 731;

/** An ongoing pattern is filled in this far ahead, and again once fewer than the second number of days are left. */
export const ONGOING_DAYS_AHEAD = 60;
export const ONGOING_REFILL_BELOW = 30;

/** The first day an ongoing pattern may start on, so that its first dates fit in the limit above. */
export const earliestOngoingStart = (todayStr) => addDays(todayStr, ONGOING_DAYS_AHEAD - MAX_PATTERN_DAYS);

/**
 * Expands a recurring pattern config into local YYYY-MM-DD strings bounded cleanly to <= 731 days.
 * With `from`, only that day and later ones; "every N days" still counts from the start date.
 */
export function generatePatternDates(pattern, from = null) {
  const clean = sanitizePatternEntry(pattern);
  if (!clean) return [];
  const start = parseLocalDateStr(clean.startDate);
  const end = parseLocalDateStr(clean.endDate);
  if (!start || !end || end < start) return [];

  const result = [];
  const firstDay = from && from > clean.startDate ? from : clean.startDate;
  const cursor = parseLocalDateStr(firstDay);
  let diffDays = daysBetween(clean.startDate, firstDay);
  const lastDiff = diffDays + MAX_PATTERN_DAYS;

  while (cursor <= end && diffDays <= lastDiff) {
    let matches = false;
    if (clean.type === 'weekly') {
      matches = clean.weekdays.includes(cursor.getDay());
    } else if (clean.type === 'monthly') {
      const day = cursor.getDate();
      const lastDay = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
      matches = clean.monthDays.includes(day)
        || (clean.useLastDay && day === lastDay && clean.monthDays.some(d => d > lastDay));
    } else if (clean.type === 'interval') {
      matches = diffDays % clean.everyDays === 0;
    }

    if (matches) {
      result.push(formatLocalDateStr(cursor));
    }

    cursor.setDate(cursor.getDate() + 1);
    diffDays += 1;
  }

  return result;
}

/**
 * The days an ongoing pattern has to gain now, and the day it is then filled up to; null when it has enough.
 * Only days after the current endDate are added, so a day the user removed stays removed. Days missed during a long
 * absence are added too: the result must not depend on how often the app was opened.
 */
export function extendOngoingPattern(pattern, todayStr = formatLocalDateStr()) {
  if (!pattern?.ongoing || daysBetween(todayStr, pattern.endDate) >= ONGOING_REFILL_BELOW) return null;
  const from = addDays(pattern.endDate, 1);
  const goal = addDays(todayStr, ONGOING_DAYS_AHEAD);
  const limit = addDays(from, MAX_PATTERN_DAYS);
  const endDate = goal < limit ? goal : limit;
  return { endDate, dates: generatePatternDates({ ...pattern, endDate }, from) };
}

/**
 * What saving a pattern does: the pattern to store, and the days to add and to remove.
 * `scheduled` tells whether the target is on the schedule on a day.
 */
export function planPatternChange({ previous, next, scheduled, todayStr = formatLocalDateStr() }) {
  let pattern = sanitizePatternEntry(next);
  if (pattern.ongoing) {
    const base = pattern.startDate > todayStr ? pattern.startDate : todayStr;
    pattern.endDate = addDays(base, ONGOING_DAYS_AHEAD);
  }
  if (!previous || (!previous.ongoing && !pattern.ongoing)) {
    const add = generatePatternDates(pattern);
    const keep = new Set(add);
    return { pattern, add, remove: previous ? generatePatternDates(previous).filter(d => !keep.has(d)) : [] };
  }

  // A change to or from an ongoing schedule is about today and later. Earlier days stay, as history.
  if (pattern.startDate < todayStr) {
    const first = generatePatternDates({ ...pattern, endDate: addDays(todayStr, MAX_PATTERN_DAYS) }, todayStr)[0] || todayStr;
    // The new start keeps the rhythm of "every N days", and keeps the stored range short
    pattern = { ...pattern, startDate: first <= pattern.endDate ? first : pattern.endDate };
  }
  const target = generatePatternDates(pattern, todayStr);
  const before = generatePatternDates(previous, todayStr);
  const covered = new Set(before);
  const keep = new Set(target);
  return {
    pattern,
    // A day both patterns have and that is not scheduled was removed by the user
    add: target.filter(d => !covered.has(d) || scheduled(d)),
    remove: before.filter(d => !keep.has(d))
  };
}

/** Everything that can be scheduled and logged: each activity, followed by its sub-activities. */
export function habitTargets(activities) {
  return activities.flatMap(activity => [
    {
      id: activity.id,
      name: activity.name,
      activityId: activity.id,
      subActivityId: null,
      // Logging one of these counts for the activity too
      childIds: (activity.subActivities || []).map(sub => sub.id)
    },
    ...(activity.subActivities || []).map(sub => ({
      id: sub.id, name: `${activity.name} — ${sub.name}`, activityId: activity.id, subActivityId: sub.id, childIds: []
    }))
  ]);
}

/**
 * The activities of one day, those with something due first, and how much of it is done.
 * A skipped habit is due but does not count, unless it was done after all.
 */
export function planForDay(activities, { scheduledIds, loggedIds, skippedIds }) {
  const groups = activities.map(activity => {
    const [self, ...subs] = habitTargets([activity]).map(target => {
      const done = [target.id, ...target.childIds].some(id => loggedIds.has(id));
      return { ...target, done, due: scheduledIds.has(target.id), skipped: !done && skippedIds.has(target.id) };
    });
    return { activity, self, subs: subs.map((sub, i) => ({ ...sub, ...activity.subActivities[i] })).sort((a, b) => b.due - a.due) };
  });
  const isDue = ({ self, subs }) => self.due || subs.some(sub => sub.due);
  const due = groups.flatMap(({ self, subs }) => [self, ...subs]).filter(target => target.due);
  const counted = due.filter(target => !target.skipped);

  return {
    dueGroups: groups.filter(isDue),
    otherGroups: groups.filter(group => !isDue(group)),
    dueCount: due.length,
    total: counted.length,
    done: counted.filter(target => target.done).length
  };
}

/**
 * The schedules, skipped days and patterns once an activity and its sub-activities have no plans any more, or null when
 * they have none. Every log stays, and so do past days and a coming day that is logged already.
 */
export function withoutPlans(activity, { schedules, logs, skipped, patterns }, todayStr = formatLocalDateStr()) {
  const targets = habitTargets([activity]);
  const next = { schedules: { ...schedules }, skipped: { ...skipped }, patterns: { ...patterns } };
  let changed = false;

  targets.forEach(({ id, childIds }) => {
    if (next.patterns[id]) {
      delete next.patterns[id];
      changed = true;
    }
    Object.keys(schedules).forEach(day => {
      const logged = (logs[day] || []).some(logId => logId === id || childIds.includes(logId));
      if (day < todayStr || logged || !schedules[day].includes(id)) return;
      next.schedules[day] = next.schedules[day].filter(other => other !== id);
      next.skipped[day] = (next.skipped[day] || []).filter(other => other !== id);
      changed = true;
    });
  });
  return changed ? next : null;
}

/** The schedules that run out within a week, the first one first. An ongoing one is here only when extending it fails. */
export function endingSchedules(patterns, activities, todayStr = formatLocalDateStr()) {
  return habitTargets(activities)
    .filter(({ id }) => patterns[id] && patterns[id].endDate >= todayStr && daysBetween(todayStr, patterns[id].endDate) <= 7)
    .map(target => ({ ...target, endDate: patterns[target.id].endDate, ongoing: patterns[target.id].ongoing }))
    .sort((a, b) => a.endDate.localeCompare(b.endDate));
}

/**
 * Evaluates schedule progress and completion rate without penalizing future or skipped days.
 * totalCompleted covers scheduled days only, like the rate; totalLogged is every day it was done.
 * When inspecting a parent activity with sub-activities, logging any sub-activity satisfies completion.
 */
export function computeActivityProgress({
  activity,
  selectedSubActivityId = null,
  schedules = {},
  logs = {},
  skipped = {},
  todayStr = formatLocalDateStr()
}) {
  const effectiveId = selectedSubActivityId || activity?.id || null;
  if (!effectiveId) {
    return {
      effectiveId: null,
      totalScheduled: 0,
      totalCompleted: 0,
      totalLogged: 0,
      totalSkipped: 0,
      totalMissed: 0,
      evaluatedCount: 0,
      completionRate: 0,
      isScheduledOnDate: () => false,
      isCompletedOnDate: () => false,
      isSkippedOnDate: () => false
    };
  }

  const subIds = !selectedSubActivityId && Array.isArray(activity?.subActivities)
    ? activity.subActivities.map(sub => sub.id)
    : [];

  const isScheduledOnDate = (dateStr) => (schedules[dateStr] || []).includes(effectiveId);
  const isCompletedOnDate = (dateStr) => {
    const dayLogs = logs[dateStr] || [];
    if (dayLogs.includes(effectiveId)) return true;
    return subIds.some(subId => dayLogs.includes(subId));
  };
  const isSkippedOnDate = (dateStr) => (skipped[dateStr] || []).includes(effectiveId);

  let totalScheduled = 0;
  let totalCompleted = 0;
  let totalSkipped = 0;
  let totalMissed = 0;
  let evaluatedCount = 0;

  Object.entries(schedules).forEach(([dateStr, scheduledIds]) => {
    if (!Array.isArray(scheduledIds) || !scheduledIds.includes(effectiveId)) return;
    totalScheduled += 1;

    const completed = isCompletedOnDate(dateStr);
    const daySkipped = isSkippedOnDate(dateStr);

    if (completed) {
      totalCompleted += 1;
      evaluatedCount += 1;
    } else if (daySkipped) {
      totalSkipped += 1;
    } else if (dateStr < todayStr) {
      totalMissed += 1;
      evaluatedCount += 1;
    }
  });

  const totalLogged = Object.keys(logs).filter(isCompletedOnDate).length;

  const completionRate = evaluatedCount > 0 ? Math.round((totalCompleted / evaluatedCount) * 100) : 0;

  return {
    effectiveId,
    totalScheduled,
    totalCompleted,
    totalLogged,
    totalSkipped,
    totalMissed,
    evaluatedCount,
    completionRate,
    isScheduledOnDate,
    isCompletedOnDate,
    isSkippedOnDate
  };
}
