/**
 * Step 3 of the move: compares every account and every document in Supabase with a dump. It only reads, and prints
 * counts and ids, never contents.
 *
 * Usage: node --env-file=.env scripts/migrate/verify.js --from <folder>
 */
import { parseArgs } from 'node:util';
import { openAdmin } from '../lib/supabaseAdmin.js';
import { compare, readDump, summary } from './transfer.js';

async function main() {
  const { from } = parseArgs({ options: { from: { type: 'string' } } }).values;
  if (!from) throw new Error('Usage: node --env-file=.env scripts/migrate/verify.js --from <folder>');
  const dump = readDump(from);
  const found = await compare(openAdmin(), dump);
  const lines = summary(found);
  console.log(`${dump.users.length} accounts and ${found.rows.length} documents in the dump of ${dump.project}`);
  lines.forEach(([text, count]) => console.log(`${String(count).padStart(6)}  ${text}`));
  [...found.wrongUsers, ...found.differentRows, ...found.extraRows, ...found.goneUsers].slice(0, 50).forEach(id => console.log(`  ${id}`));
  if (lines.some(([, count, isWrong]) => isWrong && count > 0)) throw new Error('Supabase does not hold the same as the dump');
  console.log('Everything is the same.');
}

main().catch((error) => {
  console.error(`Failed: ${error.message}`);
  process.exitCode = 1;
});
