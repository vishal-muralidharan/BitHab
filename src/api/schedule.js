import { doc, runTransaction } from 'firebase/firestore';
import { db } from '../config/firebase';
import { assertWithinLimit } from '../utils/docSize';
import { sanitizeDateMap, sanitizePatternsMap, extendOngoingPattern } from '../utils/schedule';

/**
 * Adds the next days of every ongoing pattern that runs short.
 *
 * Nobody asked for this write, so it must not undo one. A normal save replaces the whole schedules and logs maps with
 * this device's copy; this one is a transaction that decides on the server's copy and merges in new days only. It
 * fails offline instead of waiting to be sent later, and a second run finds nothing to do.
 */
export async function extendPatterns(uid, today) {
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

/**
 * Makes the user document the only home of the logs: takes over the copies of an earlier version when it holds no logs,
 * and marks it so that they are not read again. The copies stay where they are.
 */
export async function moveLogs(uid, copies) {
  const userDocRef = doc(db, 'users', uid);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(userDocRef);
    // Another device may have moved or changed them since
    if (!snap.exists() || snap.data().logsMigratedAt) return;
    const isEmpty = Object.keys(sanitizeDateMap(snap.data().logs)).length === 0;
    const payload = { ...(isEmpty && { logs: copies }), logsMigratedAt: Date.now() };
    assertWithinLimit(payload);
    transaction.set(userDocRef, payload, { merge: true });
  });
}
