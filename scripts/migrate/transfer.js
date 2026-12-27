/** The steps behind import.js and verify.js. `db` is a Supabase client with the secret key. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { TABLES, fingerprint, keyOf, planRows, toSupabaseUser, uuidFor } from './convert.js';

const PAGE = 500;
const MAX_REQUEST_BYTES = 3_000_000;

export function readDump(folder) {
  const content = readFileSync(path.join(folder, 'dump.json'), 'utf8');
  const expected = readFileSync(path.join(folder, 'dump.sha256'), 'utf8').trim();
  if (createHash('sha256').update(content).digest('hex') !== expected) throw new Error('The dump is damaged or was changed');
  return JSON.parse(content);
}

const must = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

async function listUsers(db) {
  const users = [];
  for (let page = 1; ; page += 1) {
    const { users: found } = must(await db.auth.admin.listUsers({ page, perPage: PAGE }));
    users.push(...found);
    if (found.length === 0) return users;
  }
}

async function listRows(db, table, columns) {
  const rows = [];
  for (;;) {
    const query = TABLES[table].reduce((built, column) => built.order(column), db.from(table).select(columns));
    const found = must(await query.range(rows.length, rows.length + PAGE - 1));
    if (found.length === 0) return rows;
    rows.push(...found);
  }
}

/** Compares the dump with what is in Supabase. Reads only. */
export async function compare(db, dump) {
  const plan = planRows(dump.users, dump.documents);
  const accounts = new Map((await listUsers(db)).map(user => [user.id, user]));
  const byEmail = new Map([...accounts.values()].map(user => [user.email, user.id]));
  const expectedIds = new Set(dump.users.map(user => uuidFor(user.uid)));

  const missingUsers = [];
  const wrongUsers = [];
  const takenEmails = [];
  for (const user of dump.users) {
    const id = uuidFor(user.uid);
    const email = user.email?.toLowerCase();
    const found = accounts.get(id);
    if (!found) {
      if (byEmail.has(email)) takenEmails.push(user.uid);
      else missingUsers.push(user);
    } else if (found.email !== email || found.app_metadata?.firebase_uid !== user.uid
      || Boolean(found.app_metadata?.admin) !== (user.customClaims?.admin === true)) {
      wrongUsers.push(user.uid);
    }
  }

  const stored = new Map();
  for (const table of Object.keys(TABLES)) {
    for (const row of await listRows(db, table, [...TABLES[table], 'data', 'version'].join(','))) {
      stored.set(keyOf(table, row), { hash: fingerprint(row.data), version: row.version, userId: row.user_id });
    }
  }
  const missingRows = [];
  const differentRows = [];
  const changedRows = [];
  for (const { table, row } of plan.rows) {
    const key = keyOf(table, row);
    const found = stored.get(key);
    stored.delete(key);
    if (!found) missingRows.push({ table, row });
    // The app raises the version with every change, so this one was used after the import
    else if (found.version > 1) changedRows.push(key);
    else if (found.hash !== fingerprint(row.data)) differentRows.push(key);
  }
  // What is left was not in the dump. For an imported account that is wrong; a new account may have anything
  const extraRows = [...stored].filter(([, { userId, version }]) => (userId ? expectedIds.has(userId) && version === 1 : version === 1)).map(([key]) => key);
  // An imported account that someone signed in to, or whose documents changed
  const changedIds = new Set([...changedRows.map(key => key.split('/')[1]), ...[...stored.values()].filter(row => row.version > 1).map(row => row.userId)]);
  const usedIds = [...accounts.values()].filter(user => user.app_metadata?.firebase_uid && (user.last_sign_in_at || changedIds.has(user.id))).map(user => user.id);
  const goneUsers = [...accounts.values()].filter(user => user.app_metadata?.firebase_uid && !expectedIds.has(user.id)).map(user => user.id);

  return { ...plan, accounts, missingUsers, wrongUsers, takenEmails, missingRows, differentRows, changedRows, extraRows, goneUsers, usedIds };
}

async function inBatches(items, size, run) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(run));
}

async function insertRows(db, table, rows) {
  let batch = [];
  let bytes = 0;
  const send = async () => {
    // Never over a row that is there, also when the import is run a second time
    if (batch.length > 0) must(await db.from(table).upsert(batch, { onConflict: TABLES[table].join(','), ignoreDuplicates: true }));
    batch = [];
    bytes = 0;
  };
  for (const row of rows) {
    const size = JSON.stringify(row).length;
    if (batch.length >= PAGE || bytes + size > MAX_REQUEST_BYTES) await send();
    batch.push(row);
    bytes += size;
  }
  await send();
}

/** Why this dump cannot be imported; empty when it can */
export function obstacles(dump, found) {
  const lines = [...found.problems];
  const noEmail = dump.users.filter(user => !user.email).length;
  if (noEmail > 0) lines.push(`${noEmail} accounts have no email address, so nobody could sign in to them`);
  const emails = dump.users.filter(user => user.email).map(user => user.email.toLowerCase());
  const shared = emails.length - new Set(emails).size;
  if (shared > 0) lines.push(`${shared} accounts share their email address with another one, and Supabase allows one account per address`);
  if (dump.users.some(user => user.passwordHash) && !dump.hashConfig) lines.push('The dump has no password settings (hashConfig)');
  if (found.takenEmails.length > 0) lines.push(`${found.takenEmails.length} emails belong to another account in Supabase: ${found.takenEmails.join(', ')}`);
  return lines;
}

/**
 * Adds what is missing. It never changes an account or a document that is there, so an import that stopped can be run
 * again. Not once the new app is in use: what is missing then may be something a user deleted.
 */
export async function importMissing(db, dump, found) {
  if (found.usedIds.length > 0) {
    throw new Error(`${found.usedIds.length} imported accounts were used in the new app already. Adding what is missing could bring back what they deleted, so nothing was changed.`);
  }
  await inBatches(found.missingUsers, 5, async (user) => {
    must(await db.auth.admin.createUser(toSupabaseUser(user, dump.hashConfig)));
  });
  for (const table of Object.keys(TABLES)) {
    await insertRows(db, table, found.missingRows.filter(item => item.table === table).map(item => item.row));
  }
}

/**
 * Takes a rehearsal away, for the final import: every imported account with its documents, and the flags. It refuses when
 * one of them was used in the new app, because those changes would be lost, unless `discardChanges` says that they may.
 */
export async function removeImported(db, found, { discardChanges = false } = {}) {
  const imported = [...found.accounts.values()].filter(user => user.app_metadata?.firebase_uid);
  if (found.usedIds.length > 0 && !discardChanges) {
    throw new Error(`${found.usedIds.length} imported accounts were used in the new app. What they changed there would be lost, so nothing was removed. If that was only a rehearsal, add --discard-changes.`);
  }
  for (const { table, row } of found.rows.filter(item => item.table === 'system_config')) {
    must(await db.from(table).delete().eq('id', row.id));
  }
  await inBatches(imported, 5, async (user) => { must(await db.auth.admin.deleteUser(user.id)); });
  return imported.length;
}

/** [text, how many, whether it means that something is not as in Firebase] */
export function summary(found) {
  return [
    ['accounts missing', found.missingUsers.length + found.takenEmails.length, true],
    ['accounts that differ', found.wrongUsers.length, true],
    ['documents missing', found.missingRows.length, true],
    ['documents that differ', found.differentRows.length, true],
    ['documents that are not in the dump', found.extraRows.length, true],
    ['documents that cannot be stored exactly', found.problems.length, true],
    ['accounts that are gone from Firebase', found.goneUsers.length, true],
    ['documents changed in the new app since the import', found.changedRows.length, false],
    ['documents without a place in BitHab, kept in the dump only', found.skipped.length, false]
  ];
}
