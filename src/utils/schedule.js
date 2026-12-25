import { formatLocalDateStr, parseLocalDateStr } from './date';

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

/**
 * Expands a recurring pattern config into local YYYY-MM-DD strings bounded cleanly to <= 731 days.
 */
export function generatePatternDates(pattern) {
  const clean = sanitizePatternEntry(pattern);
  if (!clean) return [];
  const start = parseLocalDateStr(clean.startDate);
  const end = parseLocalDateStr(clean.endDate);
  if (!start || !end || end < start) return [];

  const result = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  let diffDays = 0;

  while (cursor <= end && diffDays <= MAX_PATTERN_DAYS) {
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
