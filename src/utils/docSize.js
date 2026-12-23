// Firestore caps one document at 1 MiB, and the root document users/{uid} holds activities, goals,
// reminders, lists, schedules, logs, skipped marks, patterns, legacy notes and focus logs.
// This guard measures the fields a single write sends and refuses one that is close to the cap,
// so the user gets a clear message instead of a generic write failure.
//
// Planned migration (see DB-001 and DB-002 in docs/audit/AUDIT_TASKS.md): move the lists that only
// grow (logs, schedules, focus logs, notes) out of the single document into sub-collections, one
// document per date or item. After that this guard is only a safety net.

export const MAX_WRITE_BYTES = 900000;

export class StorageLimitError extends Error {
  constructor() {
    super('Your data is almost at the storage limit. Delete some old items and try again.');
    this.name = 'StorageLimitError';
    this.code = 'storage-limit';
  }
}

export function estimateBytes(obj) {
  return new Blob([JSON.stringify(obj)]).size;
}

// Throws StorageLimitError when the payload of one write is above the limit
export function assertWithinLimit(payload) {
  if (estimateBytes(payload) > MAX_WRITE_BYTES) {
    throw new StorageLimitError();
  }
}

// The message to show for a failed action: the error's own text when it is written for the user, or the given fallback
export function userMessageFor(err, fallback) {
  return ['storage-limit', 'not-loaded'].includes(err?.code) ? err.message : fallback;
}
