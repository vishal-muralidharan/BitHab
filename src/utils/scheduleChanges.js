/**
 * Changes to the schedule maps. Each takes { schedules, logs, skipped, patterns } and returns the maps that change.
 * Nothing here writes: ScheduleContext saves the result.
 */

export function addIdToDate(map, dateStr, id) {
  const dayIds = map[dateStr] || [];
  if (dayIds.includes(id)) return map;
  return { ...map, [dateStr]: [...dayIds, id] };
}

export function removeIdFromDate(map, dateStr, id) {
  const dayIds = map[dateStr] || [];
  if (!dayIds.includes(id)) return map;
  const remaining = dayIds.filter(existing => existing !== id);
  const next = { ...map };
  if (remaining.length > 0) {
    next[dateStr] = remaining;
  } else {
    delete next[dateStr];
  }
  return next;
}

/** One date set to 'planned', 'completed', 'skipped' or 'none'. */
export function withDateStatus(prev, activityId, dateStr, status) {
  if (status === 'planned') {
    return {
      schedules: addIdToDate(prev.schedules, dateStr, activityId),
      logs: removeIdFromDate(prev.logs, dateStr, activityId),
      skipped: removeIdFromDate(prev.skipped, dateStr, activityId)
    };
  }
  if (status === 'completed') {
    return {
      schedules: addIdToDate(prev.schedules, dateStr, activityId),
      logs: addIdToDate(prev.logs, dateStr, activityId),
      skipped: removeIdFromDate(prev.skipped, dateStr, activityId)
    };
  }
  if (status === 'skipped') {
    return {
      schedules: addIdToDate(prev.schedules, dateStr, activityId),
      logs: removeIdFromDate(prev.logs, dateStr, activityId),
      skipped: addIdToDate(prev.skipped, dateStr, activityId)
    };
  }
  // 'none' - remove schedule & skipped marker for this date (keep logs unless cleared explicitly? Clear scheduled + skipped)
  return {
    schedules: removeIdFromDate(prev.schedules, dateStr, activityId),
    skipped: removeIdFromDate(prev.skipped, dateStr, activityId)
  };
}

/** A pattern applied or edited. `plan` comes from planPatternChange. */
export function withPattern(prev, activityId, plan) {
  let nextSchedules = { ...prev.schedules };
  let nextSkipped = { ...prev.skipped };

  // Remove uncompleted occurrences from prior pattern inside the previous pattern's dates
  plan.remove.forEach(dateStr => {
    const isLogged = (prev.logs[dateStr] || []).includes(activityId);
    if (!isLogged) {
      nextSchedules = removeIdFromDate(nextSchedules, dateStr, activityId);
      nextSkipped = removeIdFromDate(nextSkipped, dateStr, activityId);
    }
  });

  plan.add.forEach(dateStr => {
    nextSchedules = addIdToDate(nextSchedules, dateStr, activityId);
  });

  return {
    schedules: nextSchedules,
    skipped: nextSkipped,
    patterns: {
      ...prev.patterns,
      [activityId]: plan.pattern
    }
  };
}

/** A pattern cleared, with its coming days and, for one that had an end date, the days it planned. Logged days stay. */
export function withoutPattern(prev, activityId, { todayStr, prevDates }) {
  let nextSchedules = { ...prev.schedules };
  let nextSkipped = { ...prev.skipped };

  Object.keys(nextSchedules).forEach(dateStr => {
    const isUpcomingOrPattern = dateStr >= todayStr || (prevDates ? prevDates.has(dateStr) : false);
    const isLogged = (prev.logs[dateStr] || []).includes(activityId);
    if (isUpcomingOrPattern && !isLogged) {
      nextSchedules = removeIdFromDate(nextSchedules, dateStr, activityId);
      nextSkipped = removeIdFromDate(nextSkipped, dateStr, activityId);
    }
  });

  const nextPatterns = { ...prev.patterns };
  delete nextPatterns[activityId];

  return {
    schedules: nextSchedules,
    skipped: nextSkipped,
    patterns: nextPatterns
  };
}

/** Every trace of the ids in `targets` (a Set) removed from all four maps, or null when there is none. */
export function withoutTargets({ schedules, logs, skipped, patterns }, targets) {
  const stripDateMap = (map) => {
    let changed = false;
    const next = {};
    Object.entries(map).forEach(([dateStr, dayIds]) => {
      const remaining = dayIds.filter(id => !targets.has(id));
      if (remaining.length !== dayIds.length) changed = true;
      if (remaining.length > 0) next[dateStr] = remaining;
    });
    return changed ? next : map;
  };

  const hasPattern = Object.keys(patterns).some(id => targets.has(id));
  const nextSchedules = stripDateMap(schedules);
  const nextLogs = stripDateMap(logs);
  const nextSkipped = stripDateMap(skipped);
  if (!hasPattern && nextSchedules === schedules && nextLogs === logs && nextSkipped === skipped) return null;

  return {
    schedules: nextSchedules,
    logs: nextLogs,
    skipped: nextSkipped,
    patterns: Object.fromEntries(Object.entries(patterns).filter(([id]) => !targets.has(id)))
  };
}
