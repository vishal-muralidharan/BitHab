import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

// What a Supabase project has before the migrations run, as far as they use it
const SUPABASE = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.jwt() returns jsonb language sql stable
    as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
  create publication supabase_realtime;
`;

/** A Postgres in this process with the real migrations. */
export async function createDatabase() {
  const pg = await PGlite.create();
  await pg.exec(SUPABASE);
  for (const file of readdirSync('supabase/migrations').sort()) {
    await pg.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'));
  }
  return pg;
}

/** Runs one request the way PostgREST does: in a transaction, with the role and the claims of the caller. */
export function requestAs(pg, claims, run) {
  return pg.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims ?? {})]);
    await tx.exec(`set local role ${claims?.role ?? (claims ? 'authenticated' : 'anon')}`);
    return run(tx);
  });
}

// 'data->>date' as in a PostgREST address
const column = (name) => {
  const [, base, arrow, key] = /^(\w+)(?:(->>?)(\w+))?$/.exec(name);
  return arrow ? `${base}${arrow}'${key}'` : `"${base}"`;
};

/**
 * The part of the supabase-js client that the app uses, on that database. \`fake\` changes how it behaves:
 * maxRows, offline, and beforeRequest(kind) to do something in between.
 */
export function createFakeClient(pg, { claims = null, fake = {} } = {}) {
  const channels = [];
  const session = () => (claims ? { user: { id: claims.sub } } : null);

  async function answer(kind, run) {
    client.requests.push(kind);
    if (fake.offline) return { data: null, error: { message: 'TypeError: Failed to fetch', code: '' }, status: 0 };
    try {
      const result = await requestAs(pg, claims, run);
      await fake.afterRequest?.(kind);
      return { error: null, status: 200, ...result };
    } catch (error) {
      return { data: null, error: { message: error.message, code: error.code }, status: 400 };
    }
  }

  function select(table, columns, { count } = {}) {
    const conditions = [];
    const values = [];
    const orders = [];
    let from = 0;
    let to = Infinity;
    const run = async (tx) => {
      const filter = conditions.length ? `where ${conditions.join(' and ')}` : '';
      const size = Math.min(to - from + 1, fake.maxRows ?? 1000);
      const { rows } = await tx.query(
        `select ${columns} from public.${table} ${filter} ${orders.length ? `order by ${orders.join(', ')}` : ''} limit ${size} offset ${from}`, values);
      const total = count && (await tx.query(`select count(*)::int as n from public.${table} ${filter}`, values)).rows[0].n;
      return { data: rows, count: total ?? null };
    };
    const compare = (operator) => (name, value) => {
      values.push(value);
      conditions.push(`${column(name)} ${operator} $${values.length}`);
      return builder;
    };
    const builder = {
      eq: compare('='),
      gte: compare('>='),
      match: (all) => { Object.entries(all).forEach(([name, value]) => builder.eq(name, value)); return builder; },
      not: (name) => { conditions.push(`${column(name)} is not null`); return builder; },
      order: (name, { ascending = true } = {}) => { orders.push(`${column(name)} ${ascending ? 'asc' : 'desc'}`); return builder; },
      range: (first, last) => { from = first; to = last; return builder; },
      maybeSingle: async () => {
        const result = await answer(`select ${columns} ${table}`, run);
        return { ...result, data: result.data?.[0] ?? null };
      },
      then: (resolve, reject) => answer(`select ${columns} ${table}`, run).then(resolve, reject)
    };
    return builder;
  }

  const client = {
    requests: [],
    channels,
    signInAs: (next) => { claims = next; },
    auth: { getSession: async () => ({ data: { session: session() }, error: null }) },
    from: (table) => ({ select: (columns, options) => select(table, columns, options) }),
    rpc: (name, { p_reads, p_writes }) => answer('write', async (tx) => {
      const { rows } = await tx.query(`select public.${name}($1::jsonb, $2::jsonb) as result`, [JSON.stringify(p_reads), JSON.stringify(p_writes)]);
      return { data: rows[0].result };
    }),
    channel: (name) => {
      const channel = {
        name,
        on: (_kind, filter, listener) => Object.assign(channel, { filter, listener }),
        subscribe: (status) => { channel.connect = () => status('SUBSCRIBED'); return channel; }
      };
      channels.push(channel);
      return channel;
    },
    removeChannel: (channel) => { channels.splice(channels.indexOf(channel), 1); }
  };
  return client;
}
