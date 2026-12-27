/**
 * Step 2 of the move: puts a dump of export.js into Supabase.
 *
 * Usage: node --env-file=.env scripts/migrate/import.js --from <folder>            says what it would do
 *        node --env-file=.env scripts/migrate/import.js --from <folder> --apply    adds what is missing
 *        ... --apply --replace    first removes the accounts of an earlier import (a rehearsal). It refuses when one of
 *                                 them was used in the new app; --discard-changes says that this was only a rehearsal.
 *                                 Never use that once people use the new app
 */
import { parseArgs } from 'node:util';
import { openAdmin } from '../lib/supabaseAdmin.js';
import { compare, importMissing, obstacles, readDump, removeImported, summary } from './transfer.js';

async function main() {
  const { from, apply, replace, 'discard-changes': discardChanges } = parseArgs({
    options: { from: { type: 'string' }, apply: { type: 'boolean' }, replace: { type: 'boolean' }, 'discard-changes': { type: 'boolean' } }
  }).values;
  if (!from) throw new Error('Usage: node --env-file=.env scripts/migrate/import.js --from <folder> [--apply] [--replace]');

  const dump = readDump(from);
  const db = openAdmin();
  console.log(`From ${dump.project} (${dump.exportedAt}) to ${new URL(process.env.VITE_SUPABASE_URL).host}`);
  let found = await compare(db, dump);

  const unproven = dump.users.filter(user => user.passwordHash && !user.emailVerified).length;
  console.log(`${unproven} password accounts never confirmed their email. They can sign in as before.`);
  found.skipped.forEach(path => console.log(`Stays in the dump only: ${path}`));

  const reasons = obstacles(dump, found);
  if (reasons.length > 0) throw new Error(`Nothing was changed.\n  ${reasons.join('\n  ')}`);

  if (!apply) {
    if (replace) console.log(`Would first remove ${[...found.accounts.values()].filter(user => user.app_metadata?.firebase_uid).length} imported accounts.`);
    console.log(`Would add ${replace ? dump.users.length : found.missingUsers.length} accounts and ${replace ? found.rows.length : found.missingRows.length} documents. Nothing was changed: add --apply.`);
    return;
  }
  if (replace) {
    console.log(`Removed ${await removeImported(db, found, { discardChanges })} accounts of the earlier import.`);
    found = await compare(db, dump);
  }
  await importMissing(db, dump, found);

  const after = summary(await compare(db, dump));
  after.forEach(([text, count]) => console.log(`${String(count).padStart(6)}  ${text}`));
  if (after.some(([, count, isWrong]) => isWrong && count > 0)) throw new Error('Supabase does not hold the same as the dump');
  console.log(`Done: ${dump.users.length} accounts and ${found.rows.length} documents are the same as in Firebase.`);
}

main().catch((error) => {
  console.error(`Failed: ${error.message}`);
  process.exitCode = 1;
});
