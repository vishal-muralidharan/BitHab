import { createClient } from '@supabase/supabase-js';
import { signInWithEmailAndPassword, signOut } from '../api/auth';
import { doc, onSnapshot, runTransaction } from '../api/documents';
import { supabaseConfig } from '../config/supabase';
import { DEFAULT_FEATURE_FLAGS, resolveFlags } from '../utils/featureFlags';

/**
 * Everything the admin page needs from Supabase. It uses a second client with its own sign in, so signing in here does
 * not sign in to BitHab, and a BitHab session does not open this page. The session ends with the browser tab.
 *
 * The page only decides what to show. The policies in the database decide who may write: they check the same `admin`
 * mark, which is in the part of the account that its owner cannot change.
 */
export function createAdminClient() {
  const db = createClient(supabaseConfig.url, supabaseConfig.key, {
    auth: { storageKey: 'bithab-admin-auth', storage: window.sessionStorage, detectSessionInUrl: false }
  });
  // The part of createAuth() that signing in and out needs
  const auth = { client: db, currentUser: null };
  const flagsRef = doc(db, 'system_config', 'feature_flags');

  return {
    onSession(next) {
      const { data } = db.auth.onAuthStateChange((_event, session) => {
        auth.currentUser = session?.user ?? null;
        if (!session) return next({ status: 'signedOut' });
        next({ status: session.user.app_metadata?.admin === true ? 'admin' : 'denied', email: session.user.email });
      });
      return () => data.subscription.unsubscribe();
    },
    signIn: (email, password) => signInWithEmailAndPassword(auth, email, password),
    signOut: () => signOut(auth),
    onFlags: (next, onError) => onSnapshot(flagsRef, (snapshot) => next(resolveFlags(snapshot.exists() ? snapshot.data() : null)), onError),
    /** @param {Record<string, boolean>} changes a transaction, because a plain write tries again while offline */
    async saveFlags(changes) {
      const unknown = Object.keys(changes).filter((key) => !(key in DEFAULT_FEATURE_FLAGS));
      if (unknown.length > 0) throw new Error(`Unknown feature flag: ${unknown.join(', ')}`);
      await runTransaction(db, async (transaction) => {
        transaction.set(flagsRef, changes, { merge: true });
      });
    },
  };
}
