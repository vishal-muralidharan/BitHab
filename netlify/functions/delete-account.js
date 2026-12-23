import admin from 'firebase-admin';

const REQUIRED_KEYS = ['project_id', 'client_email', 'private_key'];

/**
 * Read and check the service account from FIREBASE_SERVICE_ACCOUNT.
 * The messages name variables and keys only, never any part of the value.
 */
function readServiceAccount() {
  let raw = process.env.FIREBASE_SERVICE_ACCOUNT;

  // The old name still works for one release
  if (!raw && process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    console.warn('FIREBASE_SERVICE_ACCOUNT_KEY is deprecated and stops working in the next release: rename it to FIREBASE_SERVICE_ACCOUNT');
    raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  }

  if (!raw) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is not set');
  }

  const serviceAccount = JSON.parse(raw);
  const missing = REQUIRED_KEYS.filter(key => typeof serviceAccount?.[key] !== 'string' || !serviceAccount[key]);
  if (missing.length > 0) {
    console.error(`FIREBASE_SERVICE_ACCOUNT is missing: ${missing.join(', ')}`);
    throw new Error('FIREBASE_SERVICE_ACCOUNT is incomplete');
  }

  return serviceAccount;
}

/**
 * Initialize Firebase Admin SDK using Netlify environment credentials.
 * Throws when the credentials are missing or invalid: there is no fallback to default credentials.
 */
function getFirebaseAdmin() {
  if (admin.apps.length > 0) {
    return admin.app();
  }

  return admin.initializeApp({
    credential: admin.credential.cert(readServiceAccount())
  });
}

const MAX_SIGN_IN_AGE_SECONDS = 300;

/**
 * Netlify Serverless Function: delete-account
 * Deletes user's Firestore data and Auth record using Firebase Admin SDK
 */
export const handler = async (event) => {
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
    console.error('Firebase Admin is not configured or its credentials are invalid:', err?.name);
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
    const decodedToken = await admin.auth().verifyIdToken(idToken, true);
    uid = decodedToken.uid;
    authTime = decodedToken.auth_time;
  } catch (err) {
    console.error('Token verification error:', err);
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
    const firestore = admin.firestore();
    const userDocRef = firestore.doc(`users/${uid}`);
    await firestore.recursiveDelete(userDocRef);
    console.log(`Successfully deleted Firestore data for user: ${uid}`);
  } catch (err) {
    console.error(`Fatal error: Failed to delete Firestore data for user ${uid}:`, err);
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Could not erase your data. Your account was not deleted. Please try again.' })
    };
  }

  // 4. Delete Auth user record
  // Only runs after the data was erased. A failure here is fatal: return 500 so the user retries
  try {
    await admin.auth().deleteUser(uid);
    console.log(`Successfully deleted Auth user record for: ${uid}`);
  } catch (err) {
    console.error(`Fatal error: Failed to delete Auth user ${uid}:`, err);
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
};
