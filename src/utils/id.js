/**
 * A new unique id that starts with the given prefix, separator included: createId('goal_').
 * The creation time comes first, so ids still sort by age (Firestore returns documents in id order).
 * Uniqueness comes from crypto.randomUUID, or a random part where it does not exist (pages not served over HTTPS).
 */
export function createId(prefix) {
  const unique = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : Math.random().toString(36).slice(2, 12);
  return `${prefix}${Date.now()}-${unique}`;
}
