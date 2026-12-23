/**
 * A new unique id that starts with the given prefix, separator included: createId('goal_').
 * Uses crypto.randomUUID. Browsers without it (or pages not served over HTTPS) get the time plus a random part.
 */
export function createId(prefix) {
  const unique = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}${unique}`;
}
