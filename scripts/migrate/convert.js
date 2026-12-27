/**
 * How a Firebase account and a Firestore document look in Supabase. Used by the import and by the check after it, and
 * tested in tests/scripts/migrate.test.js.
 */
import { createHash } from 'node:crypto';

/** Marks a value in the dump that JSON has no type for */
const TYPE = '$firestore';

// Never change it: every imported account would get another id
const NAMESPACE = Buffer.from('6f2b1c0e5a2d4b6f9a5d0c3e8f417b92', 'hex');

/** The id of an account in Supabase: a UUID (version 5) that always comes out the same for the same Firebase uid. */
export function uuidFor(firebaseUid) {
  const bytes = createHash('sha1').update(NAMESPACE).update(firebaseUid).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

// Values ----------------------------------------------------------------------------------------------------------

/** A Firestore value as JSON that keeps its type, for the dump */
export function encode(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : { [TYPE]: 'number', value: String(value) };
  if (Array.isArray(value)) return value.map(encode);
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return { [TYPE]: 'bytes', value: Buffer.from(value).toString('base64') };
  if (typeof value.toDate === 'function' && Number.isFinite(value.seconds)) return { [TYPE]: 'timestamp', seconds: value.seconds, nanoseconds: value.nanoseconds };
  if (typeof value.latitude === 'number' && typeof value.isEqual === 'function') return { [TYPE]: 'geopoint', latitude: value.latitude, longitude: value.longitude };
  if (typeof value.path === 'string' && typeof value.isEqual === 'function') return { [TYPE]: 'reference', path: value.path };
  if (TYPE in value || (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) throw new Error('A value of an unknown kind');
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, encode(inner)]));
}

// Postgres cannot store these 2 in JSON
const isStorableText = (text) => !text.includes('\u0000') && text.isWellFormed();

/**
 * A value of the dump as the app reads it from Supabase. Only a Firestore date changes: it becomes an ISO text, with
 * every digit it had. Anything that would lose something throws.
 */
export function decode(value) {
  if (typeof value === 'string') {
    if (!isStorableText(value)) throw new Error('A text with a character that Postgres cannot store');
    return value;
  }
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(decode);
  if (TYPE in value) {
    if (value[TYPE] !== 'timestamp') throw new Error(`A value of the kind "${value[TYPE]}", which the app never writes`);
    const seconds = new Date(value.seconds * 1000).toISOString().slice(0, 19);
    const digits = String(value.nanoseconds).padStart(9, '0');
    // At least milliseconds, as in every date text of the app
    return `${seconds}.${digits.slice(0, 3)}${digits.slice(3).replace(/0+$/, '')}Z`;
  }
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => {
    if (!isStorableText(key)) throw new Error('A field name with a character that Postgres cannot store');
    return [key, decode(inner)];
  }));
}

const sorted = (value) => {
  if (Array.isArray(value)) return value.map(sorted);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])]));
};
/** The same for 2 documents with the same content, whatever the order of their fields */
export const fingerprint = (data) => createHash('sha256').update(JSON.stringify(sorted(data))).digest('hex');

// Accounts --------------------------------------------------------------------------------------------------------

const toBase64 = (text) => Buffer.from(text, 'base64url').toString('base64');

/** The Firebase password hash in the form that Supabase Auth checks itself, so that nobody needs a new password */
export function passwordHash({ passwordHash: hash, passwordSalt: salt }, { signerKey, saltSeparator, rounds, memoryCost }) {
  return `$fbscrypt$v=1,n=${memoryCost},r=${rounds},p=1,ss=${toBase64(saltSeparator)},sk=${toBase64(signerKey)}$${toBase64(salt)}$${toBase64(hash)}`;
}

/** What auth.admin.createUser() gets for an exported account */
export function toSupabaseUser(user, hashConfig) {
  const hasPassword = Boolean(user.passwordHash);
  const own = { ...(user.displayName && { display_name: user.displayName }), ...(user.photoURL && { avatar_url: user.photoURL }) };
  return {
    id: uuidFor(user.uid),
    email: user.email,
    // BitHab never asked for a confirmed email, and Supabase lets nobody in without one
    email_confirm: true,
    ...(hasPassword && { password_hash: passwordHash(user, hashConfig) }),
    ...(user.disabled && { ban_duration: '876000h' }),
    user_metadata: own,
    app_metadata: {
      firebase_uid: user.uid,
      firebase_created_at: new Date(user.createdAt).toISOString(),
      ...(!hasPassword && { imported_without_password: true }),
      ...(user.customClaims?.admin === true && { admin: true })
    }
  };
}

// Documents -------------------------------------------------------------------------------------------------------

export const TABLES = {
  user_documents: ['user_id'],
  user_subdocuments: ['user_id', 'collection', 'id'],
  system_config: ['id']
};
export const keyOf = (table, row) => [table, ...TABLES[table].map(column => row[column])].join('/');

/**
 * The rows for a dump. Nothing is left out without being named: `skipped` lists the paths that have no place in
 * Supabase (documents of an account that no longer exists, and collections the app does not have), `problems` the
 * documents that cannot be stored exactly.
 */
export function planRows(users, documents) {
  const uids = new Set(users.map(user => user.uid));
  const rows = [];
  const skipped = [];
  const problems = [];
  for (const { path, data } of documents) {
    const [root, owner, collection, id, ...deeper] = path.split('/');
    let place = null;
    if (root === 'users' && uids.has(owner) && deeper.length === 0) {
      place = collection === undefined
        ? { table: 'user_documents', key: { user_id: uuidFor(owner) } }
        : { table: 'user_subdocuments', key: { user_id: uuidFor(owner), collection, id } };
    } else if (path === 'system_config/feature_flags') {
      place = { table: 'system_config', key: { id: owner } };
    }
    if (!place) {
      skipped.push(path);
      continue;
    }
    try {
      rows.push({ table: place.table, row: { ...place.key, data: decode(data), version: 1 } });
    } catch (error) {
      problems.push(`${path}: ${error.message}`);
    }
  }
  return { rows, skipped, problems };
}
