import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { doc, getDoc, setDoc, onSnapshot, collection, getDocs, runTransaction } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { useOnSignOut } from '../hooks/useOnSignOut';
import { useReadStatus } from '../hooks/useReadStatus';
import { useToday } from '../hooks/useToday';
import { assertWithinLimit } from '../utils/docSize';
import { formatLocalDateStr } from '../utils/date';
import { sanitizeDateMap, sanitizePatternsMap, generatePatternDates, extendOngoingPattern, planPatternChange, withoutPlans } from '../utils/schedule';
import { logError } from '../utils/reportError';

const ScheduleContext = createContext();

export function useSchedule() {
  return useContext(ScheduleContext);
}

export { formatLocalDateStr };
export { MAX_PATTERN_DAYS, earliestOngoingStart, generatePatternDates, computeActivityProgress } from '../utils/schedule';

/**
 * Adds the next days of every ongoing pattern that runs short.
 *
 * Nobody asked for this write, so it must not undo one. A normal save replaces the whole schedules and logs maps with
 * this device's copy; this one is a transaction that decides on the server's copy and merges in new days only. It
 * fails offline instead of waiting to be sent later, and a second run finds nothing to do.
 */
async function extendPatterns(uid, today) {
  const userDocRef = doc(db, 'users', uid);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(userDocRef);
    if (!snap.exists()) return;
    const data = snap.data();
    const stored = sanitizeDateMap(data.schedules);
    const newDays = {};
    const newEnds = {};
    Object.entries(sanitizePatternsMap(data.schedulePatterns)).forEach(([targetId, pattern]) => {
      const extension = extendOngoingPattern(pattern, today);
      if (!extension) return;
      newEnds[targetId] = { endDate: extension.endDate };
      extension.dates.forEach(dateStr => {
        const day = newDays[dateStr] || stored[dateStr] || [];
        if (!day.includes(targetId)) newDays[dateStr] = [...day, targetId];
      });
    });
    if (Object.keys(newEnds).length === 0) return;
    const payload = { schedules: newDays, schedulePatterns: newEnds, lastUpdated: Date.now() };
    assertWithinLimit({ schedules: { ...stored, ...newDays }, logs: data.logs || {}, more: payload.schedulePatterns });
    transaction.set(userDocRef, payload, { merge: true });
  });
}

export function ScheduleProvider({ children }) {
  const { currentUser } = useAuth();

  // schedules maps dateStr (YYYY-MM-DD) -> array of activityIds
  const [schedules, setSchedules] = useState({});
  // logs maps dateStr (YYYY-MM-DD) -> array of activityIds that were completed
  const [logs, setLogs] = useState({});
  // skipped maps dateStr (YYYY-MM-DD) -> array of activityIds explicitly skipped
  const [skipped, setSkipped] = useState({});
  // patterns maps targetId -> recurring pattern config
  const [patterns, setPatterns] = useState({});
  const [loading, setLoading] = useState(true);

  const schedulesRef = useRef({});
  const logsRef = useRef({});
  const skippedRef = useRef({});
  const patternsRef = useRef({});
  const writeChainRef = useRef(Promise.resolve());
  const mutationSeqRef = useRef(0);
  const pendingWritesRef = useRef(0);
  // Changes are refused until the stored data is read, so that they cannot replace it
  const { status, whenReady, markReady, markFailed } = useReadStatus(currentUser);
  const today = useToday();
  const extendChainRef = useRef(Promise.resolve());

  const applyLocalState = (next) => {
    schedulesRef.current = next.schedules;
    logsRef.current = next.logs;
    skippedRef.current = next.skipped;
    patternsRef.current = next.patterns;
    setSchedules(next.schedules);
    setLogs(next.logs);
    setSkipped(next.skipped);
    setPatterns(next.patterns);
  };

  // Nobody signed in: clear the state while rendering, not in an effect. The refs are cleared in the effect below.
  useOnSignOut(currentUser, () => {
    setSchedules({});
    setLogs({});
    setSkipped({});
    setPatterns({});
    setLoading(false);
  });

  useEffect(() => {
    if (!currentUser) {
      schedulesRef.current = {};
      logsRef.current = {};
      skippedRef.current = {};
      patternsRef.current = {};
      return;
    }

    const userDocRef = doc(db, 'users', currentUser.uid);
    let isMounted = true;

    async function initialFetch() {
      try {
        const docSnap = await getDoc(userDocRef);
        if (isMounted && docSnap && pendingWritesRef.current === 0) {
          const data = (docSnap.exists() && docSnap.data()) || {};
          const nextSchedules = sanitizeDateMap(data.schedules);
          let nextLogs = sanitizeDateMap(data.logs);
          const nextSkipped = sanitizeDateMap(data.scheduleSkipped);
          const nextPatterns = sanitizePatternsMap(data.schedulePatterns);

          // False when the old logs could not be read; an empty cache resolves instead of failing
          let legacyRead = true;

          // Legacy subcollection fallback if top-level logs is empty
          if (Object.keys(nextLogs).length === 0) {
            try {
              const logsCol = collection(db, 'users', currentUser.uid, 'logs');
              const subSnap = await getDocs(logsCol);
              if (subSnap?.metadata?.fromCache) legacyRead = false;
              if (subSnap && !subSnap.empty) {
                const subLogs = {};
                subSnap.forEach(subDoc => {
                  const subData = subDoc.data();
                  if (Array.isArray(subData.loggedSubActivityIds)) {
                    subLogs[subDoc.id] = subData.loggedSubActivityIds;
                  }
                });
                const cleanedSubLogs = sanitizeDateMap(subLogs);
                if (Object.keys(cleanedSubLogs).length > 0) {
                  nextLogs = cleanedSubLogs;
                  // Only the copy to the root document: when it fails, the logs were still read
                  try {
                    await setDoc(userDocRef, { logs: cleanedSubLogs }, { merge: true });
                  } catch (err) {
                    console.warn('Could not copy the old logs to the user document:', err);
                  }
                }
              }
            } catch (err) {
              console.warn('Subcollection logs fallback check error:', err);
              legacyRead = false;
            }
          }

          if (isMounted && pendingWritesRef.current === 0) {
            applyLocalState({
              schedules: nextSchedules,
              logs: nextLogs,
              skipped: nextSkipped,
              patterns: nextPatterns
            });
            // Only the server's answer counts: a cached document can be empty or partial.
            // What did load is shown either way, but changes stay refused unless it is everything.
            if (legacyRead && !docSnap.metadata?.fromCache) markReady(currentUser.uid);
            else markFailed(currentUser.uid);
          }
        }
      } catch (error) {
        logError('Error loading schedule data initial fetch:', error);
        if (isMounted) markFailed(currentUser.uid);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();

    const unsubscribe = onSnapshot(userDocRef, (docSnap) => {
      if (isMounted && docSnap && docSnap.exists() && pendingWritesRef.current === 0) {
        const data = docSnap.data() || {};
        const nextSchedules = sanitizeDateMap(data.schedules);
        const nextLogs = sanitizeDateMap(data.logs);
        const nextSkipped = sanitizeDateMap(data.scheduleSkipped);
        const nextPatterns = sanitizePatternsMap(data.schedulePatterns);

        if (JSON.stringify(schedulesRef.current) !== JSON.stringify(nextSchedules)) {
          schedulesRef.current = nextSchedules;
          setSchedules(nextSchedules);
        }
        if (JSON.stringify(logsRef.current) !== JSON.stringify(nextLogs)) {
          logsRef.current = nextLogs;
          setLogs(nextLogs);
        }
        if (JSON.stringify(skippedRef.current) !== JSON.stringify(nextSkipped)) {
          skippedRef.current = nextSkipped;
          setSkipped(nextSkipped);
        }
        if (JSON.stringify(patternsRef.current) !== JSON.stringify(nextPatterns)) {
          patternsRef.current = nextPatterns;
          setPatterns(nextPatterns);
        }
      }
      if (isMounted) setLoading(false);
    }, (error) => {
      logError('Error in ScheduleContext onSnapshot listener:', error);
      if (isMounted) setLoading(false);
    });

    return () => {
      isMounted = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [currentUser, markReady, markFailed]);

  const runsShort = Object.values(patterns).some(pattern => extendOngoingPattern(pattern, today));

  // Also runs again after each schedule change, because a save from this device can undo an extension it had not seen
  useEffect(() => {
    if (!currentUser || status !== 'ready' || !runsShort || navigator.onLine === false) return;
    extendChainRef.current = extendChainRef.current
      .then(() => writeChainRef.current.catch(() => undefined))
      .then(() => extendPatterns(currentUser.uid, today))
      // The next change, day or visit tries again. The page says so when the days are about to run out.
      .catch(error => logError('Could not extend the ongoing schedules:', error));
  }, [currentUser, status, runsShort, today, schedules, logs, skipped]);

  function commitScheduleUpdate(updater, touchedLogDates = []) {
    const prevState = {
      schedules: schedulesRef.current,
      logs: logsRef.current,
      skipped: skippedRef.current,
      patterns: patternsRef.current
    };

    const rawNext = updater(prevState);
    const nextState = {
      schedules: sanitizeDateMap(rawNext.schedules ?? prevState.schedules),
      logs: sanitizeDateMap(rawNext.logs ?? prevState.logs),
      skipped: sanitizeDateMap(rawNext.skipped ?? prevState.skipped),
      patterns: sanitizePatternsMap(rawNext.patterns ?? prevState.patterns)
    };

    const seq = ++mutationSeqRef.current;
    applyLocalState(nextState);

    if (!currentUser) {
      return Promise.resolve();
    }

    pendingWritesRef.current += 1;

    const writePromise = writeChainRef.current
      .catch(() => undefined)
      .then(async () => {
        const userDocRef = doc(db, 'users', currentUser.uid);
        const payload = {
          schedules: nextState.schedules,
          logs: nextState.logs,
          scheduleSkipped: nextState.skipped,
          schedulePatterns: nextState.patterns,
          lastUpdated: Date.now()
        };
        assertWithinLimit(payload);
        await setDoc(userDocRef, payload, {
          mergeFields: ['schedules', 'logs', 'scheduleSkipped', 'schedulePatterns', 'lastUpdated']
        });

        for (const dateStr of touchedLogDates) {
          if (!dateStr) continue;
          try {
            const subLogRef = doc(db, 'users', currentUser.uid, 'logs', dateStr);
            await setDoc(subLogRef, {
              loggedSubActivityIds: nextState.logs[dateStr] || [],
              lastUpdated: Date.now()
            }, { merge: true });
          } catch {
            // Gracefully continue
          }
        }
      })
      .catch((error) => {
        if (mutationSeqRef.current === seq) {
          applyLocalState(prevState);
        }
        logError('Error saving schedule data:', error);
        throw error;
      })
      .finally(() => {
        pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
      });

    writeChainRef.current = writePromise;
    return writePromise;
  }

  function addIdToDate(map, dateStr, id) {
    const dayIds = map[dateStr] || [];
    if (dayIds.includes(id)) return map;
    return { ...map, [dateStr]: [...dayIds, id] };
  }

  function removeIdFromDate(map, dateStr, id) {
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

  // Add an activity to a specific date
  function scheduleActivity(activityId, dateStr) {
    if (!activityId || !dateStr) return Promise.resolve();
    const currentDaySchedules = schedulesRef.current[dateStr] || [];
    const currentDaySkipped = skippedRef.current[dateStr] || [];
    if (currentDaySchedules.includes(activityId) && !currentDaySkipped.includes(activityId)) {
      return Promise.resolve();
    }

    return commitScheduleUpdate(prev => ({
      schedules: addIdToDate(prev.schedules, dateStr, activityId),
      skipped: removeIdFromDate(prev.skipped, dateStr, activityId)
    }));
  }

  // Remove an activity from a specific date
  function unscheduleActivity(activityId, dateStr) {
    if (!activityId || !dateStr) return Promise.resolve();
    const currentDaySchedules = schedulesRef.current[dateStr] || [];
    const currentDaySkipped = skippedRef.current[dateStr] || [];
    if (!currentDaySchedules.includes(activityId) && !currentDaySkipped.includes(activityId)) {
      return Promise.resolve();
    }

    return commitScheduleUpdate(prev => ({
      schedules: removeIdFromDate(prev.schedules, dateStr, activityId),
      skipped: removeIdFromDate(prev.skipped, dateStr, activityId)
    }));
  }

  // Explicitly set a date's status: 'planned' | 'completed' | 'skipped' | 'none'
  function setDateStatus(activityId, dateStr, status) {
    if (!activityId || !dateStr) return Promise.resolve();
    const touchedLogDates = status === 'completed' || (logsRef.current[dateStr] || []).includes(activityId)
      ? [dateStr]
      : [];

    return commitScheduleUpdate(prev => {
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
    }, touchedLogDates);
  }

  // Apply or edit a recurring schedule pattern for an activity/sub-activity
  function applySchedulePattern(activityId, rawPattern) {
    if (!activityId) return Promise.resolve();
    if (!rawPattern || typeof rawPattern !== 'object') return Promise.resolve();
    const plan = planPatternChange({
      previous: patternsRef.current[activityId],
      next: rawPattern,
      scheduled: dateStr => (schedulesRef.current[dateStr] || []).includes(activityId)
    });

    return commitScheduleUpdate(prev => {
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
    });
  }

  // Clear saved pattern and remove future/unlogged scheduled occurrences
  function clearSchedulePattern(activityId) {
    if (!activityId) return Promise.resolve();
    const todayStr = formatLocalDateStr();
    const prevPattern = patternsRef.current[activityId];
    // Past days of an ongoing schedule stay, as history
    const prevDates = prevPattern && !prevPattern.ongoing ? new Set(generatePatternDates(prevPattern)) : null;

    return commitScheduleUpdate(prev => {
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
    });
  }

  // Toggle activity completion for a date
  // Logging a sub-activity completes its parent too, so the parent's skip goes with it
  function toggleActivityLog(activityId, dateStr, parentId = null) {
    if (!activityId || !dateStr) return Promise.resolve();
    const currentDayLogs = logsRef.current[dateStr] || [];
    const isCompleted = currentDayLogs.includes(activityId);

    return commitScheduleUpdate(prev => ({
      logs: isCompleted
        ? removeIdFromDate(prev.logs, dateStr, activityId)
        : addIdToDate(prev.logs, dateStr, activityId),
      skipped: !isCompleted
        ? removeIdFromDate(removeIdFromDate(prev.skipped, dateStr, activityId), dateStr, parentId)
        : prev.skipped
    }), [dateStr]);
  }

  // Remove deleted activity and sub-activity ids from all four maps in one write
  function purgeTargets(ids) {
    const targets = new Set((ids || []).filter(Boolean));
    if (targets.size === 0) return Promise.resolve();

    const touchedLogDates = [];
    const stripDateMap = (map, trackDates) => {
      let changed = false;
      const next = {};
      Object.entries(map).forEach(([dateStr, dayIds]) => {
        const remaining = dayIds.filter(id => !targets.has(id));
        if (remaining.length !== dayIds.length) {
          changed = true;
          if (trackDates) touchedLogDates.push(dateStr);
        }
        if (remaining.length > 0) next[dateStr] = remaining;
      });
      return changed ? next : map;
    };

    const hasPattern = Object.keys(patternsRef.current).some(id => targets.has(id));
    const nextSchedules = stripDateMap(schedulesRef.current, false);
    const nextLogs = stripDateMap(logsRef.current, true);
    const nextSkipped = stripDateMap(skippedRef.current, false);
    if (
      !hasPattern &&
      nextSchedules === schedulesRef.current &&
      nextLogs === logsRef.current &&
      nextSkipped === skippedRef.current
    ) {
      return Promise.resolve();
    }

    return commitScheduleUpdate(prev => ({
      schedules: nextSchedules,
      logs: nextLogs,
      skipped: nextSkipped,
      patterns: Object.fromEntries(Object.entries(prev.patterns).filter(([id]) => !targets.has(id)))
    }), touchedLogDates);
  }

  // For an archived activity: its pattern and coming days go, its logs and past days stay
  function removePlans(activity) {
    const current = { schedules: schedulesRef.current, logs: logsRef.current, skipped: skippedRef.current, patterns: patternsRef.current };
    if (!withoutPlans(activity, current)) return Promise.resolve();
    return commitScheduleUpdate(prev => withoutPlans(activity, prev));
  }

  const value = {
    status,
    schedules,
    logs,
    skipped,
    patterns,
    loading,
    purgeTargets: (...args) => whenReady(() => purgeTargets(...args)),
    removePlans: (...args) => whenReady(() => removePlans(...args)),
    scheduleActivity: (...args) => whenReady(() => scheduleActivity(...args)),
    unscheduleActivity: (...args) => whenReady(() => unscheduleActivity(...args)),
    setDateStatus: (...args) => whenReady(() => setDateStatus(...args)),
    applySchedulePattern: (...args) => whenReady(() => applySchedulePattern(...args)),
    clearSchedulePattern: (...args) => whenReady(() => clearSchedulePattern(...args)),
    toggleActivityLog: (...args) => whenReady(() => toggleActivityLog(...args))
  };

  return (
    <ScheduleContext.Provider value={value}>
      {children}
    </ScheduleContext.Provider>
  );
}
