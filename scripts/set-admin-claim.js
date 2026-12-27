/**
 * Makes 1 user an admin, which the admin page and the database policies check.
 *
 * Usage: node --env-file=.env scripts/set-admin-claim.js USER_ID [--dry-run]
 * It reads VITE_SUPABASE_URL and SUPABASE_SECRET_KEY. A dry run needs nothing and changes nothing.
 */
import { pathToFileURL } from 'node:url';
import { openAdmin } from './lib/supabaseAdmin.js';

/** @returns {Promise<number>} the exit code */
export async function run(argv, { open, write }) {
  const uid = argv.find((arg) => !arg.startsWith('--'));
  if (!uid) {
    write('Usage: node --env-file=.env scripts/set-admin-claim.js USER_ID [--dry-run]');
    return 1;
  }
  if (argv.includes('--dry-run')) {
    write(`Dry run: would make ${uid} an admin. Nothing changed.`);
    return 0;
  }
  try {
    // app_metadata, because a user can change user_metadata. Supabase keeps the other keys
    const { error } = await open().auth.admin.updateUserById(uid, { app_metadata: { admin: true } });
    if (error) throw error;
    write(`${uid} is an admin. It counts from the next sign in at /admin/login.`);
    return 0;
  } catch (error) {
    write(`Failed: ${error.message}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await run(process.argv.slice(2), { open: openAdmin, write: (line) => process.stdout.write(`${line}\n`) });
}
