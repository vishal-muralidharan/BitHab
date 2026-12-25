import { connectAuthEmulator } from 'firebase/auth';
import { connectFirestoreEmulator } from 'firebase/firestore';

const usesEmulators = (env) => env.DEV && env.VITE_USE_EMULATORS === 'true';

/**
 * With `npm run dev` and VITE_USE_EMULATORS=true the app talks to the local emulators only, under a project id that
 * exists nowhere else. A production build never does this. Use it to try feature flags without changing them for
 * real people. VITE_AUTH_EMULATOR_PORT and VITE_FIRESTORE_EMULATOR_PORT change the ports.
 */
export const localConfig = (env, config) => (usesEmulators(env) ? { ...config, projectId: 'demo-bithab' } : config);

export function connectLocalEmulators(env, auth, db) {
  if (!usesEmulators(env)) return;
  connectAuthEmulator(auth, `http://127.0.0.1:${env.VITE_AUTH_EMULATOR_PORT || 9099}`, { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', Number(env.VITE_FIRESTORE_EMULATOR_PORT || 8385));
}
