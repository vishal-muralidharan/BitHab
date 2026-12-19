import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * State for one field of a stored document, with serialized writes.
 *
 * mutate(updater) applies the change to the local state at once, then calls persist(nextValue).
 * Writes run one after another in call order, each starting from the latest local value, so rapid
 * changes never overwrite each other with stale data. When a write fails and no newer change was
 * made since, the state rolls back to the value before that change, and the returned promise rejects.
 * Updates that arrive from the server (applyRemote) are ignored while a write is pending, so they
 * cannot undo a local change that is still being saved.
 *
 * Options:
 * - initialValue: the value before anything is loaded
 * - sanitize(raw): turns any value into a valid one; applied to every change and every remote value
 * - persist(nextValue): async function that stores the value; use null when nobody is signed in,
 *   and changes then stay local
 *
 * Returns { value, mutate, pending, applyRemote, reset, getValue, hasPendingWrites }.
 */
export function useSerializedDocField({ initialValue, sanitize = (raw) => raw, persist = null }) {
  const [value, setValue] = useState(initialValue);
  const [pending, setPending] = useState(false);

  const initialRef = useRef(initialValue);
  const valueRef = useRef(initialValue);
  const writeChainRef = useRef(Promise.resolve());
  const mutationSeqRef = useRef(0);
  const pendingWritesRef = useRef(0);
  const sanitizeRef = useRef(sanitize);
  const persistRef = useRef(persist);

  // Keep the latest callbacks for mutate and applyRemote, which must stay the same function between renders
  useEffect(() => {
    sanitizeRef.current = sanitize;
    persistRef.current = persist;
  });

  const mutate = useCallback((updater) => {
    const prevValue = valueRef.current;
    const nextValue = sanitizeRef.current(updater(prevValue));
    const seq = ++mutationSeqRef.current;

    valueRef.current = nextValue;
    setValue(nextValue);

    const write = persistRef.current;
    if (!write) return Promise.resolve();

    pendingWritesRef.current += 1;
    setPending(true);

    const writePromise = writeChainRef.current
      .catch(() => {})
      .then(() => write(nextValue))
      .catch((error) => {
        if (mutationSeqRef.current === seq) {
          valueRef.current = prevValue;
          setValue(prevValue);
        }
        throw error;
      })
      .finally(() => {
        pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
        if (pendingWritesRef.current === 0) setPending(false);
      });

    writeChainRef.current = writePromise;
    return writePromise;
  }, []);

  // A value read from the server. Returns false when it was ignored because a write is pending.
  const applyRemote = useCallback((raw) => {
    if (pendingWritesRef.current > 0) return false;
    const nextValue = sanitizeRef.current(raw);
    valueRef.current = nextValue;
    setValue(prev => (JSON.stringify(prev) === JSON.stringify(nextValue) ? prev : nextValue));
    return true;
  }, []);

  // Back to the initial value, for example on sign-out
  const reset = useCallback(() => {
    valueRef.current = initialRef.current;
    setValue(initialRef.current);
  }, []);

  const getValue = useCallback(() => valueRef.current, []);
  const hasPendingWrites = useCallback(() => pendingWritesRef.current > 0, []);

  return { value, mutate, pending, applyRemote, reset, getValue, hasPendingWrites };
}
