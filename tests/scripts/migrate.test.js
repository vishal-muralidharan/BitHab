import { mkdtempSync, writeFileSync } from 'node:fs';
import { createHash, createCipheriv, scryptSync } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, createFakeClient, requestAs } from '../db/database';
import { decode, encode, fingerprint, passwordHash, planRows, toSupabaseUser, uuidFor } from '../../scripts/migrate/convert';
import { compare, importMissing, obstacles, readDump, removeImported, summary } from '../../scripts/migrate/transfer';

const HASH_CONFIG = { signerKey: Buffer.from('a signer key??>>').toString('base64'), saltSeparator: 'Bw==', rounds: 8, memoryCost: 14 };
const account = (uid, more = {}) => ({
  uid, email: `${uid}@bithab.local`, emailVerified: false, displayName: null, photoURL: null, disabled: false,
  providers: ['password'], customClaims: {}, createdAt: 'Tue, 03 Feb 2026 10:00:00 GMT', lastSignInAt: null,
  passwordHash: '_-8=', passwordSalt: 'c2FsdA==', ...more
});

const serviceRole = { role: 'service_role' };

/** The admin client of a Supabase project, on the real tables. Auth itself is a list of users. */
function createAdmin(pg) {
  const users = new Map();
  const reader = createFakeClient(pg, { claims: serviceRole });
  const change = async (run) => {
    try {
      await requestAs(pg, serviceRole, run);
      return { data: null, error: null };
    } catch (error) {
      return { data: null, error: { message: error.message } };
    }
  };
  return {
    users,
    failAfter: Infinity,
    auth: {
      admin: {
        listUsers: async ({ page, perPage }) => ({ data: { users: [...users.values()].slice((page - 1) * perPage, page * perPage) }, error: null }),
        async createUser(given) {
          if (users.size >= this.owner.failAfter) return { data: null, error: { message: 'The connection was lost' } };
          users.set(given.id, { ...given, app_metadata: { provider: 'email', providers: ['email'], ...given.app_metadata } });
          await pg.query('insert into auth.users (id) values ($1)', [given.id]);
          return { data: {}, error: null };
        },
        deleteUser: async (id) => {
          users.delete(id);
          await pg.query('delete from auth.users where id = $1', [id]);
          return { data: {}, error: null };
        }
      }
    },
    from: (table) => ({
      ...reader.from(table),
      upsert: (rows, { onConflict, ignoreDuplicates }) => change(async (tx) => {
        expect(ignoreDuplicates).toBe(true);
        for (const row of rows) {
          const names = Object.keys(row);
          await tx.query(
            `insert into public.${table} (${names.join(', ')}) values (${names.map((_, i) => `$${i + 1}`).join(', ')}) on conflict (${onConflict}) do nothing`,
            names.map(name => (name === 'data' ? JSON.stringify(row.data) : row[name])));
        }
      }),
      delete: () => ({ eq: (name, value) => change(tx => tx.query(`delete from public.${table} where ${name} = $1`, [value])) })
    })
  };
}

const wrong = (found) => summary(found).filter(([, count, isWrong]) => isWrong && count > 0).map(([text]) => text);

describe('moving the data', () => {
  describe('values', () => {
    const timestamp = (seconds, nanoseconds) => ({ seconds, nanoseconds, toDate: () => new Date(seconds * 1000) });

    it('keeps every JSON value as it is', () => {
      const data = { text: 'ünï 👋 "q" \\', zero: 0, float: 0.1, big: 1767225600000, yes: true, none: null, list: [1, [], {}], map: { '2026-01-01': { a: '' } } };
      expect(decode(JSON.parse(JSON.stringify(encode(data))))).toEqual(data);
    });

    it('turns a Firestore date into an ISO text with all its digits', () => {
      expect(decode(encode(timestamp(1767225600, 0)))).toBe('2026-01-01T00:00:00.000Z');
      expect(decode(encode(timestamp(1767225600, 123456000)))).toBe('2026-01-01T00:00:00.123456Z');
    });

    it('refuses what Postgres cannot hold instead of changing it', () => {
      expect(() => decode('a\u0000b')).toThrow('cannot store');
      expect(() => decode({ ['\u0000']: 1 })).toThrow('cannot store');
      expect(() => decode('\ud800')).toThrow('cannot store');
      expect(() => decode(encode(NaN))).toThrow('never writes');
      expect(() => decode(encode(Buffer.from('x')))).toThrow('never writes');
    });

    it('compares documents without looking at the order of the fields', () => {
      expect(fingerprint({ a: 1, b: { c: 2, d: 3 } })).toBe(fingerprint({ b: { d: 3, c: 2 }, a: 1 }));
      expect(fingerprint({ a: [1, 2] })).not.toBe(fingerprint({ a: [2, 1] }));
      expect(fingerprint({ a: 1 })).not.toBe(fingerprint({ a: '1' }));
    });
  });

  describe('accounts', () => {
    it('gives a Firebase uid always the same UUID', () => {
      expect(uuidFor('abc')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(uuidFor('abc')).toBe('1c236898-85f2-5edb-b7d9-090a42a84534');
      expect(uuidFor('abc')).not.toBe(uuidFor('abd'));
    });

    it('writes the password hash in standard base64, which Supabase reads', () => {
      const text = passwordHash(account('a'), HASH_CONFIG);
      expect(text).toBe(`$fbscrypt$v=1,n=14,r=8,p=1,ss=Bw==,sk=${HASH_CONFIG.signerKey}$c2FsdA==$/+8=`);
    });

    it('keeps the parts of a real Firebase hash, so that the same password still matches', () => {
      // Firebase: scrypt over salt + separator gives a key, which encrypts the signer key
      const encrypt = (password, { salt, separator, signer, n, r }) => {
        const key = scryptSync(password, Buffer.concat([salt, separator]), 64, { N: 2 ** n, r, p: 1, maxmem: 2 ** 28 });
        return createCipheriv('aes-256-ctr', key.subarray(0, 32), Buffer.alloc(16)).update(signer);
      };
      const salt = Buffer.from('some salt');
      const hash = encrypt('correct horse', { salt, separator: Buffer.from('Bw==', 'base64'), signer: Buffer.from(HASH_CONFIG.signerKey, 'base64'), n: 14, r: 8 });
      const text = passwordHash({ passwordHash: hash.toString('base64url'), passwordSalt: salt.toString('base64url') }, HASH_CONFIG);

      const [, n, r, ss, sk, storedSalt, storedHash] = /^\$fbscrypt\$v=1,n=(\d+),r=(\d+),p=1,ss=([^,]+),sk=([^$]+)\$([^$]+)\$(.+)$/.exec(text);
      const again = (password) => encrypt(password, {
        salt: Buffer.from(storedSalt, 'base64'), separator: Buffer.from(ss, 'base64'), signer: Buffer.from(sk, 'base64'), n: Number(n), r: Number(r)
      }).toString('base64');
      expect(again('correct horse')).toBe(storedHash);
      expect(again('wrong horse')).not.toBe(storedHash);
    });

    it('carries over the name, the admin right, the join date and a block', () => {
      expect(toSupabaseUser(account('a', { displayName: 'Ann', customClaims: { admin: true }, disabled: true }), HASH_CONFIG)).toMatchObject({
        id: uuidFor('a'), email: 'a@bithab.local', email_confirm: true, ban_duration: '876000h',
        user_metadata: { display_name: 'Ann' },
        app_metadata: { firebase_uid: 'a', firebase_created_at: '2026-02-03T10:00:00.000Z', admin: true }
      });
    });

    it('marks an account that only used Google', () => {
      const user = toSupabaseUser(account('g', { passwordHash: null, passwordSalt: null }), null);
      expect(user).not.toHaveProperty('password_hash');
      expect(user.app_metadata).toMatchObject({ imported_without_password: true });
      expect(user.app_metadata).not.toHaveProperty('admin');
    });
  });

  it('names every document that has no place, and every one it cannot store exactly', () => {
    const plan = planRows([account('a')], [
      { path: 'users/a', data: { goals: [] } },
      { path: 'users/a/unknown/x', data: { kept: true } },
      { path: 'users/gone', data: {} },
      { path: 'users/a/notes/n/deeper/d', data: {} },
      { path: 'other/x', data: {} },
      { path: 'system_config/feature_flags', data: { on: true } },
      { path: 'users/a/notes/bad', data: { text: '\u0000' } }
    ]);
    expect(plan.rows.map(item => [item.table, item.row.collection ?? null])).toEqual([['user_documents', null], ['user_subdocuments', 'unknown'], ['system_config', null]]);
    expect(plan.skipped).toEqual(['users/gone', 'users/a/notes/n/deeper/d', 'other/x']);
    expect(plan.problems).toHaveLength(1);
  });

  it('refuses a dump that was changed', () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'bithab-dump-'));
    const content = JSON.stringify({ project: 'p', users: [], documents: [] });
    writeFileSync(path.join(folder, 'dump.json'), content);
    writeFileSync(path.join(folder, 'dump.sha256'), createHash('sha256').update(content).digest('hex'));
    expect(readDump(folder).project).toBe('p');
    writeFileSync(path.join(folder, 'dump.json'), `${content} `);
    expect(() => readDump(folder)).toThrow('damaged');
  });

  describe('import', () => {
    let pg;
    let db;
    let dump;
    beforeEach(async () => {
      pg = await createDatabase();
      db = createAdmin(pg);
      db.auth.admin.owner = db;
      dump = {
        project: 'p',
        hashConfig: HASH_CONFIG,
        users: [account('a'), account('b'), account('empty')],
        documents: [
          // "logs" has another shape than the app writes today, and must still come over as it is
          { path: 'users/a', data: { goals: [{ id: 1, title: 'Run' }], logs: [], notesMigratedAt: 1 } },
          { path: 'users/b', data: { notes: [] } },
          { path: 'system_config/feature_flags', data: { analytics: true } },
          // More than one page
          ...Array.from({ length: 1201 }, (_, i) => ({ path: `users/a/focusSessions/s${i}`, data: { duration: i, date: '2026-01-01' } }))
        ]
      };
    }, 30000);
    const importAll = async () => importMissing(db, dump, await compare(db, dump));

    it('brings everything over unchanged, and a second run changes nothing', async () => {
      const before = await compare(db, dump);
      expect(obstacles(dump, before)).toEqual([]);
      expect(wrong(before)).toEqual(['accounts missing', 'documents missing']);

      await importAll();
      const after = await compare(db, dump);
      expect(wrong(after)).toEqual([]);
      expect(after.missingRows).toEqual([]);
      const { rows } = await pg.query('select data, version from public.user_documents where user_id = $1', [uuidFor('a')]);
      expect(rows).toEqual([{ data: dump.documents[0].data, version: 1 }]);
      expect((await pg.query('select count(*)::int as n from public.user_subdocuments')).rows[0].n).toBe(1201);

      await importAll();
      expect(wrong(await compare(db, dump))).toEqual([]);
    }, 30000);

    it('goes on where it stopped', async () => {
      db.failAfter = 1;
      await expect(importAll()).rejects.toThrow('connection was lost');
      db.failAfter = Infinity;
      await importAll();
      expect(wrong(await compare(db, dump))).toEqual([]);
    }, 30000);

    it('finds a document that differs, one that is missing, one too many and a wrong account', async () => {
      await importAll();
      const id = uuidFor('a');
      await pg.query(`update public.user_documents set data = '{"goals": []}' where user_id = $1`, [id]);
      await pg.query(`delete from public.user_subdocuments where id = 's7'`);
      await pg.query(`insert into public.user_subdocuments (user_id, collection, id) values ($1, 'notes', 'more')`, [id]);
      db.users.get(uuidFor('b')).email = 'other@bithab.local';
      const found = await compare(db, dump);
      expect(found.differentRows).toEqual([`user_documents/${id}`]);
      expect(found.missingRows.map(item => item.row.id)).toEqual(['s7']);
      expect(found.extraRows).toEqual([`user_subdocuments/${id}/notes/more`]);
      expect(found.wrongUsers).toEqual(['b']);
    }, 30000);

    it('adds nothing any more once an imported account was used, so that a deleted thing stays deleted', async () => {
      await importAll();
      db.users.get(uuidFor('a')).last_sign_in_at = '2026-12-27T00:00:00Z';
      await db.auth.admin.deleteUser(uuidFor('b'));
      await expect(importAll()).rejects.toThrow('used in the new app');
      expect(db.users.has(uuidFor('b'))).toBe(false);
    }, 30000);

    it('replaces a rehearsal with a newer dump, but leaves new accounts alone', async () => {
      await importAll();
      const own = '11111111-1111-4111-8111-111111111111';
      await db.auth.admin.createUser({ id: own, email: 'new@bithab.local', app_metadata: {} });
      await pg.query('insert into public.user_documents (user_id) values ($1)', [own]);
      dump = { ...dump, users: [account('a')], documents: [{ path: 'users/a', data: { goals: [] } }, { path: 'system_config/feature_flags', data: { analytics: false } }] };

      expect(wrong(await compare(db, dump))).toEqual(['documents that differ', 'documents that are not in the dump', 'accounts that are gone from Firebase']);
      expect(await removeImported(db, await compare(db, dump))).toBe(3);
      await importAll();
      expect(wrong(await compare(db, dump))).toEqual([]);
      expect([...db.users.keys()].sort()).toEqual([own, uuidFor('a')].sort());
    }, 30000);

    it('does not replace accounts whose owners changed something, unless told so', async () => {
      await importAll();
      await requestAs(pg, { sub: uuidFor('a'), role: 'authenticated' }, tx => tx.query('update public.user_documents set data = \'{"goals": []}\''));
      const found = await compare(db, dump);
      expect(found.changedRows).toEqual([`user_documents/${uuidFor('a')}`]);
      expect(wrong(found)).toEqual([]);
      await expect(removeImported(db, found)).rejects.toThrow('would be lost');
      expect(db.users.size).toBe(3);
      expect(await removeImported(db, found, { discardChanges: true })).toBe(3);
    }, 30000);

    it('stops before it starts when an account cannot come over', async () => {
      await db.auth.admin.createUser({ id: '11111111-1111-4111-8111-111111111111', email: 'a@bithab.local', app_metadata: {} });
      dump.users.push(account('noemail', { email: null }), account('twin', { email: 'B@bithab.local' }));
      dump.hashConfig = null;
      const lines = obstacles(dump, await compare(db, dump));
      expect(lines).toHaveLength(4);
      expect(lines.join()).toMatch(/no email.*share their email.*hashConfig.*another account in Supabase: a/);
    }, 30000);
  });
});
