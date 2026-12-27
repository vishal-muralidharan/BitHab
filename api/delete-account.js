import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { flushLogs, sendLog } from './_lib/sentry.js';

const MAX_SIGN_IN_AGE_SECONDS = 300;

/** One JSON line per event, so the function log can be searched. */
function logEvent(level, event, details = {}) {
  console[level](JSON.stringify({ level, event, ...details }));
  sendLog(level, event, details);
}

/** A stable stand-in for a uid, so the logs do not hold the uid itself. */
const hashUid = (uid) => createHash('sha256').update(String(uid)).digest('hex').slice(0, 16);

/** Only the code or name of an error: its message can hold the uid, or part of a credential. */
const errorType = (err) => String(err?.code ?? err?.name ?? 'Error');

const answer = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** The secret key passes every access rule, so it exists only here, on the server. */
function openAdmin() {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const missing = [!url && 'VITE_SUPABASE_URL', !key && 'SUPABASE_SECRET_KEY'].filter(Boolean);
  if (missing.length > 0) {
    logEvent('error', 'admin-not-configured', { missing });
    return null;
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

/**
 * When the user last gave a password or came from Google, in seconds. Renewing a token does not change it.
 * Call this only with a token that Supabase has accepted: it does not check the signature.
 */
function lastSignIn(token) {
  try {
    const { amr } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return Math.max(...amr.map(entry => entry.timestamp).filter(Number.isFinite));
  } catch {
    return -Infinity;
  }
}

async function deleteAccount(request) {
  // 1. The token of the signed-in user
  const [, token] = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '') ?? [];
  if (!token) return answer(401, { error: 'Unauthorized: Missing or invalid Bearer token.' });

  // Missing settings are a server problem (500), not a failed login (401)
  const admin = openAdmin();
  if (!admin) return answer(500, { error: 'Server is not configured' });

  // 2. Supabase checks the token and that its session still exists, so one of a signed-out session is refused
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) {
    logEvent('error', 'token-rejected', { error: errorType(error) });
    return answer(401, { error: 'Unauthorized: Failed to verify authentication token.' });
  }
  const { id: uid } = data.user;

  // 3. Deleting an account needs a recent sign-in
  if (!(Date.now() / 1000 - lastSignIn(token) <= MAX_SIGN_IN_AGE_SECONDS)) {
    return answer(401, { error: 'reauth-required' });
  }

  // 4. Every document refers to the sign-in record and goes with it ("on delete cascade"). It is one step in the
  // database: either everything is deleted, or nothing is and the user can try again
  const { error: deleteError } = await admin.auth.admin.deleteUser(uid);
  if (deleteError) {
    logEvent('error', 'account-delete-failed', { user: hashUid(uid), error: errorType(deleteError) });
    return answer(500, { error: 'Could not erase your data. Your account was not deleted. Please try again.' });
  }

  logEvent('info', 'account-deleted', { user: hashUid(uid) });
  return answer(200, { success: true, message: 'Account and associated personal data deleted successfully.' });
}

/** Vercel Function: deletes the account of the caller and all of its data. Vercel answers other methods with 405. */
export async function POST(request) {
  try {
    return await deleteAccount(request);
  } catch (err) {
    logEvent('error', 'account-delete-failed', { error: errorType(err) });
    return answer(500, { error: 'Could not erase your data. Your account was not deleted. Please try again.' });
  } finally {
    await flushLogs();
  }
}
