/**
 * Gives 1 user the `admin` claim, which the admin page and the Firestore rules check.
 *
 * Usage: node scripts/set-admin-claim.js UID [--dry-run]
 * It reads the service account JSON from FIREBASE_SERVICE_ACCOUNT. A dry run needs nothing and changes nothing.
 */
import { pathToFileURL } from 'node:url';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

/** @returns {Promise<number>} the exit code */
export async function run(argv, { openAuth, write }) {
  const uid = argv.find((arg) => !arg.startsWith('--'));
  if (!uid) {
    write('Usage: node scripts/set-admin-claim.js UID [--dry-run]');
    return 1;
  }
  if (argv.includes('--dry-run')) {
    write(`Dry run: would give the admin claim to ${uid}. Nothing changed.`);
    return 0;
  }
  try {
    const auth = openAuth();
    const { customClaims } = await auth.getUser(uid);
    await auth.setCustomUserClaims(uid, { ...customClaims, admin: true });
    write(`${uid} has the admin claim. It counts from the next sign in at /admin/login.`);
    return 0;
  } catch (error) {
    // A parse error can quote the credential, so only its name is shown
    write(`Failed: ${error instanceof SyntaxError ? 'FIREBASE_SERVICE_ACCOUNT is not valid JSON' : error.message}`);
    return 1;
  }
}

function openAuth() {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set');
  return getAuth(initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await run(process.argv.slice(2), { openAuth, write: (line) => process.stdout.write(`${line}\n`) });
}
