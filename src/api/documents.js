import { createId } from '../utils/id';

/**
 * The documents of BitHab in Supabase, with the few functions of the Firestore SDK that the app was written for.
 * Each document is one row with its fields as JSON. The tables, the access rules and commit_writes() are in
 * supabase/migrations.
 *
 *   doc(db, 'users', uid)                     the user document
 *   doc(db, 'users', uid, collection, id)     a sub-document
 *   doc(db, 'system_config', 'feature_flags')
 *
 * What the callers rely on, and what the tests in tests/db check:
 * - A failed read or write rejects with a `code`: 'permission-denied', 'unavailable' (no connection) or the server's.
 * - Nobody ever gets data from before a write of this tab that was still on its way: reads wait for it, and listeners
 *   hear nothing until it is done.
 */

const PAGE_SIZE = 1000;
const MAX_TRANSACTION_TRIES = 5;
const WRITE_RETRY_MS = [1000, 3000];
const LISTEN_RETRY_MS = [2000, 5000, 15000, 30000];

const wait = (ms) => new Promise(resolve => { setTimeout(resolve, ms); });

export class DocumentError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = 'DocumentError';
    this.code = code;
  }
}

// supabase-js resolves with an error instead of rejecting. A request that never got an answer has no code
function toDocumentError({ code, message }, status) {
  if (code === '42501' || status === 401 || status === 403) return new DocumentError('permission-denied', message);
  if (!code || status === 0) return new DocumentError('unavailable', message);
  return new DocumentError(code, message);
}

// References ------------------------------------------------------------------------------------------------------

export function doc(db, ...path) {
  return { db, path, key: path.join('/'), id: path.at(-1) };
}

export function collection(db, ...path) {
  return { db, path, rules: [] };
}

export const query = (source, ...rules) => ({ ...source, rules: [...source.rules, ...rules] });
/** Only `>=` on a text field: nothing else is used */
export function where(field, operator, value) {
  if (operator !== '>=' || typeof value !== 'string') throw new DocumentError('invalid-argument', 'Only >= with a text is supported');
  return (rows) => rows.gte(`data->>${field}`, value);
}
/** Documents without the field are left out */
export const orderBy = (field, direction = 'asc') => (rows) => (
  rows.not(`data->${field}`, 'is', null).order(`data->${field}`, { ascending: direction === 'asc' })
);
export const limit = (count) => Object.assign((rows) => rows, { max: count });

// The rows of one document, and the change events to listen to
function rowOf({ path }) {
  const [root, owner, name, id] = path;
  if (root === 'system_config') return { table: 'system_config', match: { id: owner }, filter: `id=eq.${owner}` };
  if (name === undefined) return { table: 'user_documents', match: { user_id: owner }, filter: `user_id=eq.${owner}` };
  return { table: 'user_subdocuments', match: { user_id: owner, collection: name, id } };
}

// Snapshots -------------------------------------------------------------------------------------------------------

// Always the server's own answer
const METADATA = { fromCache: false, hasPendingWrites: false };

const snapshotOf = (id, row) => ({
  id,
  version: row ? row.version : 0,
  exists: () => Boolean(row),
  // A copy, so that a caller that changes it does not change what the others get
  data: () => (row ? structuredClone(row.data) : undefined),
  metadata: METADATA
});

// Values ----------------------------------------------------------------------------------------------------------

const SERVER_TIME = Symbol('serverTimestamp');
/** The time of the server, as an ISO text. Only for a field at the top of a document. */
export const serverTimestamp = () => SERVER_TIME;

// JSON would drop undefined and turn NaN into null without a word
function assertStorable(value, name) {
  if (value === undefined || value === SERVER_TIME || typeof value === 'function' || (typeof value === 'number' && !Number.isFinite(value))) {
    throw new DocumentError('invalid-argument', `Unsupported value in "${name}"`);
  }
  if (value && typeof value === 'object') Object.entries(value).forEach(([key, inner]) => assertStorable(inner, name || key));
}

function setStep(ref, data, { merge = false, mergeFields } = {}) {
  const times = Object.keys(data).filter(field => data[field] === SERVER_TIME);
  const fields = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== SERVER_TIME));
  Object.entries(fields).forEach(([field, value]) => assertStorable(value, field));
  const mode = mergeFields ? 'fields' : merge ? 'merge' : 'replace';
  return { op: 'set', path: ref.path, data: fields, mode, times, ...(mergeFields && { fields: mergeFields.filter(field => !times.includes(field)) }) };
}

// What this tab knows about a document ----------------------------------------------------------------------------

// client -> key of the document -> { pending, writes, settled, reading, version, watch }
const clients = new WeakMap();

function stateOf({ db, key }) {
  if (!clients.has(db)) clients.set(db, new Map());
  const documents = clients.get(db);
  if (!documents.has(key)) documents.set(key, { pending: 0, writes: 0, settled: Promise.resolve(), reading: null, version: 0, watch: null });
  return documents.get(key);
}

// Reading ---------------------------------------------------------------------------------------------------------

// Without a valid session the server answers with no rows, which would look like an empty account
async function assertSignedIn({ db, path }) {
  if (path[0] !== 'users') return;
  const { data, error } = await db.auth.getSession();
  if (data?.session?.user.id === path[1]) return;
  if (!data?.session && error) throw new DocumentError('unavailable', 'The session could not be renewed');
  throw new DocumentError('permission-denied', 'Another account, or none, is signed in');
}

async function fetchRow(ref, columns = 'data,version') {
  await assertSignedIn(ref);
  const { table, match } = rowOf(ref);
  const { data, error, status } = await ref.db.from(table).select(columns).match(match).maybeSingle();
  if (error) throw toDocumentError(error, status);
  return data;
}

/** Every provider asks for the user document when it starts: they share one request. */
function readShared(ref, state) {
  if (!state.reading) {
    const reading = fetchRow(ref).finally(() => {
      if (state.reading === reading) state.reading = null;
    });
    state.reading = reading;
  }
  return state.reading;
}

async function readLatest(ref) {
  const state = stateOf(ref);
  let wasOlder = false;
  for (;;) {
    if (state.pending > 0) await state.settled;
    const { writes } = state;
    const row = await readShared(ref, state);
    const version = row?.version ?? 0;
    // A write started meanwhile
    if (state.writes !== writes) continue;
    // An answer that was overtaken by a newer one is read again. The second time it is true: the row was deleted
    if (version >= state.version || wasOlder) {
      state.version = version;
      return row;
    }
    wasOlder = true;
  }
}

export async function getDoc(ref) {
  return snapshotOf(ref.id, await readLatest(ref));
}

export async function getDocs({ db, path, rules }) {
  await assertSignedIn({ db, path });
  const [, owner, name] = path;
  const max = rules.find(rule => rule.max)?.max ?? Infinity;
  const rows = [];
  // The server gives at most so many rows at once, without saying that there are more, so the count is asked for
  for (let total = Infinity; rows.length < Math.min(total, max);) {
    const selected = db.from('user_subdocuments').select('id,data,version', { count: 'exact' }).eq('user_id', owner).eq('collection', name);
    const { data, count, error, status } = await rules.reduce((built, rule) => rule(built), selected)
      .order('id')
      .range(rows.length, Math.min(rows.length + PAGE_SIZE, max) - 1);
    if (error) throw toDocumentError(error, status);
    if (data.length === 0) break;
    rows.push(...data);
    total = count;
  }
  const docs = rows.map(row => snapshotOf(row.id, row));
  return { docs, size: docs.length, empty: docs.length === 0, forEach: (visit) => docs.forEach(visit), metadata: METADATA };
}

// Writing ---------------------------------------------------------------------------------------------------------

async function commit(db, reads, steps, { retry }) {
  const states = [...new Set(steps.map(step => step.path.join('/')))].map(key => stateOf({ db, key }));
  let settle;
  const settled = new Promise(resolve => { settle = resolve; });
  states.forEach(state => {
    state.pending += 1;
    state.writes += 1;
    state.reading = null;
    state.settled = Promise.all([state.settled, settled]);
  });

  try {
    for (let attempt = 0; ; attempt += 1) {
      const { data, error, status } = await db.rpc('commit_writes', { p_reads: reads, p_writes: steps });
      if (!error) {
        steps.forEach((step, i) => { stateOf({ db, key: step.path.join('/') }).version = data[i]; });
        return;
      }
      const failure = toDocumentError(error, status);
      // A write is safe to send twice: it sets fields to values, and a new document has its id already
      if (!retry || failure.code !== 'unavailable' || attempt >= WRITE_RETRY_MS.length) throw failure;
      await wait(WRITE_RETRY_MS[attempt]);
    }
  } finally {
    states.forEach(state => { state.pending -= 1; });
    settle();
    states.forEach(state => state.watch?.refresh());
  }
}

/**
 * Without options it replaces the document. `merge` merges maps key by key and replaces everything else; `mergeFields`
 * replaces exactly the named fields.
 */
export async function setDoc(ref, data, options) {
  await commit(ref.db, [], [setStep(ref, data, options)], { retry: true });
}

export async function addDoc({ db, path }, data) {
  const ref = doc(db, ...path, createId(''));
  await setDoc(ref, data);
  return ref;
}

export async function deleteDoc(ref) {
  await commit(ref.db, [], [{ op: 'delete', path: ref.path }], { retry: true });
}

/**
 * Runs `change` with { get, set } and writes everything it set in one step. When a document it read was changed by
 * somebody else meanwhile, nothing is written and `change` runs again. Fails at once without a connection.
 */
export async function runTransaction(db, change) {
  for (let attempt = 1; ; attempt += 1) {
    const reads = new Map();
    const steps = [];
    const result = await change({
      get: async (ref) => {
        const row = await fetchRow(ref);
        if (!reads.has(ref.key)) reads.set(ref.key, { path: ref.path, version: row?.version ?? 0 });
        return snapshotOf(ref.id, row);
      },
      set: (ref, data, options) => { steps.push(setStep(ref, data, options)); }
    });
    if (steps.length === 0) return result;
    try {
      await commit(db, [...reads.values()], steps, { retry: false });
      return result;
    } catch (error) {
      if (error.code !== 'PT409') throw error;
      if (attempt >= MAX_TRANSACTION_TRIES) throw new DocumentError('aborted', 'The document kept changing');
      await wait(Math.random() * 100 * attempt);
    }
  }
}

// Listening -------------------------------------------------------------------------------------------------------

let channelNumber = 0;

/** One subscription per document, shared by everybody in this tab who listens to it. */
function createWatch(ref, state) {
  const observers = new Set();
  const { table, filter } = rowOf(ref);
  let last = null;
  let busy = false;
  let next = null;
  let closed = false;
  let failures = 0;
  let retryTimer;

  const deliver = (observer) => observer.next(snapshotOf(ref.id, last.row));

  // Reads the document and passes it on when it is new. A change event is only a sign to do this: the event of a
  // large row can come without its data, and events can be missed.
  async function refresh() {
    // The end of the write calls this again
    if (closed || state.pending > 0) return;
    if (busy) {
      next = refresh;
      return;
    }
    busy = true;
    next = null;
    try {
      const row = await readLatest(ref);
      failures = 0;
      if (closed || state.pending > 0) return;
      if (!last || (last.row?.version ?? 0) !== (row?.version ?? 0)) {
        last = { row };
        [...observers].forEach(deliver);
      }
    } catch (error) {
      if (closed) return;
      failures += 1;
      // Told once. It goes on trying, so that the page recovers by itself
      if (failures === 1) [...observers].forEach(observer => observer.onError?.(error));
      clearTimeout(retryTimer);
      if (error.code !== 'permission-denied') {
        retryTimer = setTimeout(refresh, LISTEN_RETRY_MS[Math.min(failures, LISTEN_RETRY_MS.length) - 1]);
      }
    } finally {
      busy = false;
      next?.();
    }
  }

  // A cheap look at the version first: used when nothing says that there is a change
  async function check() {
    if (busy) {
      next ??= check;
      return;
    }
    if (last) {
      const row = await fetchRow(ref, 'version').catch(() => null);
      if (row && row.version === last.row?.version) return;
    }
    refresh();
  }

  const onReturn = () => { if (document.visibilityState !== 'hidden') check(); };
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('online', onReturn);

  // A name of its own each time, because a channel that is still closing cannot be joined again
  channelNumber += 1;
  const channel = ref.db.channel(`${ref.key}#${channelNumber}`)
    .on('postgres_changes', { event: '*', schema: 'public', table, filter }, ({ new: row }) => {
      // The echo of a write that was read already
      if (last && row?.version && row.version <= (last.row?.version ?? 0)) return;
      state.reading = null;
      refresh();
    })
    // Also after a lost connection: what changed in between sent no event
    .subscribe(status => { if (status === 'SUBSCRIBED') check(); });

  refresh();

  return {
    refresh,
    add(observer) {
      observers.add(observer);
      if (last) queueMicrotask(() => { if (observers.has(observer)) deliver(observer); });
    },
    remove(observer) {
      observers.delete(observer);
      if (observers.size > 0 || closed) return;
      closed = true;
      state.watch = null;
      clearTimeout(retryTimer);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('online', onReturn);
      ref.db.removeChannel(channel);
    }
  };
}

/** Calls `next` with the document now and after every change. Returns the function that stops it. */
export function onSnapshot(ref, next, onError) {
  const state = stateOf(ref);
  const observer = { next, onError };
  state.watch ??= createWatch(ref, state);
  const { watch } = state;
  watch.add(observer);
  return () => watch.remove(observer);
}
