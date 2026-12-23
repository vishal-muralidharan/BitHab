import { useCallback, useState } from 'react';

export class NotLoadedError extends Error {
  constructor() {
    super('Your data has not loaded yet, so this was not saved. Try again in a moment or reload the page.');
    this.name = 'NotLoadedError';
    this.code = 'not-loaded';
  }
}

const UNREAD = { uid: null, status: 'loading' };

/**
 * Whether the signed-in user's stored data has been read. Until then a provider's lists are empty,
 * and saving one of them would replace the stored list.
 *
 * - status: 'loading' | 'ready' | 'error'
 * - whenReady(change): runs change() and returns its promise. Until the status is 'ready' it refuses with
 *   NotLoadedError instead, before anything happens
 * - markReady(uid): call once the server's answer for this user is in state
 * - markFailed(uid): call when the read failed; a later markReady still counts
 */
export function useReadStatus(currentUser) {
  const uid = currentUser?.uid ?? null;
  const [read, setRead] = useState(UNREAD);

  // Signing out empties the providers, so the next sign-in has to read again, even for the same user
  if (uid === null && read !== UNREAD) setRead(UNREAD);

  const status = uid !== null && read.uid === uid ? read.status : 'loading';

  const markReady = useCallback((forUid) => {
    setRead(prev => (prev.uid === forUid && prev.status === 'ready' ? prev : { uid: forUid, status: 'ready' }));
  }, []);
  const markFailed = useCallback((forUid) => {
    // A late failure does not undo a read that already succeeded
    setRead(prev => (prev.uid === forUid && prev.status === 'ready' ? prev : { uid: forUid, status: 'error' }));
  }, []);

  // Signed out there is nothing stored to replace, and changes stay local
  const whenReady = (change) => (
    uid === null || status === 'ready' ? change() : Promise.reject(new NotLoadedError())
  );

  return { status, whenReady, markReady, markFailed };
}
