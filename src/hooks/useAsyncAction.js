import { useCallback, useState } from 'react';
import { userMessageFor } from '../utils/docSize';
import { reportError } from '../utils/reportError';

/**
 * Runs an async action and keeps a user-facing error message when it fails.
 * run(fn, fallbackMessage) resolves to true on success and false on failure, so a caller can keep
 * the user's input when the save did not go through.
 */
export function useAsyncAction() {
  const [error, setError] = useState('');

  const run = useCallback(async (fn, fallbackMessage) => {
    setError('');
    try {
      await fn();
      return true;
    } catch (err) {
      console.error('Action failed:', err);
      reportError(err, { source: 'useAsyncAction' });
      setError(userMessageFor(err, fallbackMessage));
      return false;
    }
  }, []);

  const clearError = useCallback(() => setError(''), []);

  return { run, error, clearError };
}
