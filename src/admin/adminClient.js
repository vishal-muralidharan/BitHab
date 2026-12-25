import { initializeApp } from 'firebase/app';
import { browserSessionPersistence, initializeAuth, onIdTokenChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getFirestore, onSnapshot, runTransaction } from 'firebase/firestore';
import { firebaseConfig } from '../config/firebase';
import { connectLocalEmulators } from '../utils/emulators';
import { DEFAULT_FEATURE_FLAGS, resolveFlags } from '../utils/featureFlags';

/**
 * Everything the admin page needs from Firebase. It uses a second Firebase app with its own sign in, so signing in
 * here does not sign in to BitHab, and a BitHab session does not open this page. The session ends with the browser tab.
 *
 * The page only decides what to show. The Firestore rules decide who may write: they check the same `admin` claim.
 */
export function createAdminClient(env = import.meta.env) {
  const app = initializeApp(firebaseConfig, 'admin');
  const auth = initializeAuth(app, { persistence: browserSessionPersistence });
  const db = getFirestore(app);
  connectLocalEmulators(env, auth, db);
  const flagsRef = doc(db, 'system_config', 'feature_flags');

  return {
    onSession(next) {
      let latest = null;
      return onIdTokenChanged(auth, async (user) => {
        latest = user;
        if (!user) return next({ status: 'signedOut' });
        let isAdmin = false;
        try {
          isAdmin = (await user.getIdTokenResult()).claims.admin === true;
        } catch (error) {
          console.error('[Admin] Could not read the admin claim:', error);
        }
        // The user may have signed out while the claim was read
        if (latest === user) next({ status: isAdmin ? 'admin' : 'denied', email: user.email });
      });
    },
    signIn: (email, password) => signInWithEmailAndPassword(auth, email, password),
    signOut: () => signOut(auth),
    onFlags: (next, onError) => onSnapshot(flagsRef, (snapshot) => next(resolveFlags(snapshot.exists() ? snapshot.data() : null)), onError),
    /** @param {Record<string, boolean>} changes a transaction, because a plain write waits forever while offline */
    async saveFlags(changes) {
      const unknown = Object.keys(changes).filter((key) => !(key in DEFAULT_FEATURE_FLAGS));
      if (unknown.length > 0) throw new Error(`Unknown feature flag: ${unknown.join(', ')}`);
      await runTransaction(db, async (transaction) => {
        transaction.set(flagsRef, changes, { merge: true });
      });
    },
  };
}
