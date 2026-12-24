import { createHash } from 'node:crypto';
import { initializeApp, getApps, getApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { flushLogs, sendLog } from '../lib/sentry.js';

const REQUIRED_KEYS = ['project_id', 'client_email', 'private_key'];

/** One JSON line per event, so the function log can be searched. */
function logEvent(level, event, details = {}) {
  console[level](JSON.stringify({ level, event, ...details }));
  sendLog(level, event, details);
}

/** A stable stand-in for a uid, so the logs do not hold the uid itself. */
const hashUid = (uid) => createHash('sha256').update(String(uid)).digest('hex').slice(0, 16);

/** Only the code or name of an error: its message can hold a path with the uid, or part of a credential. */
const errorType = (err) => String(err?.code ?? err?.name ?? 'Error');

/**
 * Read and check the service account from FIREBASE_SERVICE_ACCOUNT.
 * The messages name variables and keys only, never any part of the value.
 */
function readServiceAccount() {
  let raw = process.env.FIREBASE_SERVICE_ACCOUNT;

  // The old name still works for one release
  if (!raw && process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    logEvent('warn', 'service-account-old-name', {
      message: 'FIREBASE_SERVICE_ACCOUNT_KEY is deprecated and stops working in the next release: rename it to FIREBASE_SERVICE_ACCOUNT'
    });
    raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  }

  if (!raw) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is not set');
  }

  const serviceAccount = JSON.parse(raw);
  const missing = REQUIRED_KEYS.filter(key => typeof serviceAccount?.[key] !== 'string' || !serviceAccount[key]);
  if (missing.length > 0) {
    logEvent('error', 'service-account-incomplete', { missing });
    throw new Error('FIREBASE_SERVICE_ACCOUNT is incomplete');
  }

  return serviceAccount;
}

/**
 * Initialize Firebase Admin SDK using Netlify environment credentials.
 * Throws when the credentials are missing or invalid: there is no fallback to default credentials.
 */
function getFirebaseAdmin() {
  if (getApps().length > 0) {
    return getApp();
  }

  return initializeApp({
    credential: cert(readServiceAccount())
  });
}

const MAX_SIGN_IN_AGE_SECONDS = 300;

/**
 * Netlify Serverless Function: delete-account
 * Deletes user's Firestore data and Auth record using Firebase Admin SDK
 */
export const handler = async (event) => {
  try {
    return await deleteAccount(event);
  } finally {
    await flushLogs();
  }
};

async function deleteAccount(event) {
  // 1. Accept POST requests only
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: {
        'Content-Type': 'application/json',
        'Allow': 'POST'
      },
      body: JSON.stringify({ error: 'Method Not Allowed. Only POST requests are accepted.' })
    };
  }

  // 2. Extract and verify Bearer token
  const authHeader = event.headers.authorization || event.headers.Authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      statusCode: 401,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Unauthorized: Missing or invalid Bearer token.' })
    };
  }

  const idToken = authHeader.split('Bearer ')[1].trim();

  // A missing or broken service account is a server problem (500), not a failed login (401)
  try {
    getFirebaseAdmin();
  } catch (err) {
    // Log only the error type: a JSON parse message can quote part of the credential text
    logEvent('error', 'admin-not-configured', { error: errorType(err) });
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Server is not configured' })
    };
  }

  let uid;
  let authTime;
  try {
    // checkRevoked = true: a token of a signed-out or revoked session is rejected
    const decodedToken = await getAuth().verifyIdToken(idToken, true);
    uid = decodedToken.uid;
    authTime = decodedToken.auth_time;
  } catch (err) {
    logEvent('error', 'token-rejected', { error: errorType(err) });
    return {
      statusCode: 401,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Unauthorized: Failed to verify authentication token.' })
    };
  }

  // Deleting an account needs a recent sign-in: auth_time is when the user last authenticated, not when the token was issued
  const secondsSinceSignIn = Date.now() / 1000 - authTime;
  if (typeof authTime !== 'number' || !(secondsSinceSignIn <= MAX_SIGN_IN_AGE_SECONDS)) {
    return {
      statusCode: 401,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'reauth-required' })
    };
  }

  // 3. Delete all Firestore data for user (root profile and subcollections)
  // This step is fatal: if the data cannot be erased, the Auth user is kept so the user can retry
  try {
    const firestore = getFirestore();
    const userDocRef = firestore.doc(`users/${uid}`);
    await firestore.recursiveDelete(userDocRef);
    logEvent('info', 'data-deleted', { user: hashUid(uid) });
  } catch (err) {
    logEvent('error', 'data-delete-failed', { user: hashUid(uid), error: errorType(err) });
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Could not erase your data. Your account was not deleted. Please try again.' })
    };
  }

  // 4. Delete Auth user record
  // Only runs after the data was erased. A failure here is fatal: return 500 so the user retries
  try {
    await getAuth().deleteUser(uid);
    logEvent('info', 'auth-user-deleted', { user: hashUid(uid) });
  } catch (err) {
    logEvent('error', 'auth-delete-failed', { user: hashUid(uid), error: errorType(err) });
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Your data was erased, but your sign-in record could not be deleted. Please try again.' })
    };
  }

  // 5. Return success
  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      success: true,
      message: 'Account and associated personal data deleted successfully.'
    })
  };
}
