import { doc, getDoc, getDocs, collection, runTransaction } from './documents';
import { auth, db } from '../config/supabase';
import { assertRoomFor, planRestore, RestoreError } from '../utils/restore';

const DELETE_REQUEST_TIMEOUT_MS = 15000;

/**
 * Delete current user account and all personal data via the delete-account function
 * @returns {Promise<{ success: boolean }>}
 */
export async function deleteUserAccount() {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('No authenticated user found. Please sign in again.');
  }

  // The function checks in this token when the user last signed in
  const { data } = await db.auth.getSession();
  if (!data.session) {
    throw new Error('No authenticated user found. Please sign in again.');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DELETE_REQUEST_TIMEOUT_MS);

  let response;
  try {
    response = await fetch('/api/delete-account', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${data.session.access_token}`
      },
      signal: controller.signal
    });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('The request timed out. Please check your connection and try again.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    if (errorData.error === 'reauth-required') {
      const reauthError = new Error('Please sign in again to delete your account.');
      reauthError.code = 'reauth-required';
      throw reauthError;
    }
    throw new Error(errorData.error || `Server error (${response.status}): Failed to delete account.`);
  }

  return response.json();
}

/**
 * Export all personal user data directly from the database, client-side
 * @returns {Promise<object>} Complete user data export object
 */
export async function exportUserData() {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('No authenticated user found. Please sign in again.');
  }

  const uid = currentUser.uid;

  // 1. Fetch Root User Document
  const userRef = doc(db, 'users', uid);
  const userSnap = await getDoc(userRef);
  const rootData = userSnap.exists() ? (userSnap.data() || {}) : {};

  // Sub-collection reads that fail are collected so the export never claims to be complete when it is not.
  const failedReads = [];

  // 2. Fetch Daily Notes Subcollection (/users/{uid}/notes)
  const dailyNotes = [];
  try {
    const dailyNotesSnap = await getDocs(collection(db, 'users', uid, 'notes'));
    dailyNotesSnap.forEach(d => dailyNotes.push({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn('Export: daily notes subcollection query failed', err);
    failedReads.push('notes');
  }

  // 3. Fetch General Notes Subcollection (/users/{uid}/generalNotes)
  const generalNotes = [];
  try {
    const generalNotesSnap = await getDocs(collection(db, 'users', uid, 'generalNotes'));
    generalNotesSnap.forEach(d => generalNotes.push({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn('Export: general notes subcollection query failed', err);
    failedReads.push('general notes');
  }

  // 4. Fetch Activity Logs Subcollection (/users/{uid}/logs)
  const logsSubcollection = [];
  try {
    const logsSnap = await getDocs(collection(db, 'users', uid, 'logs'));
    logsSnap.forEach(d => logsSubcollection.push({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn('Export: activity logs subcollection query failed', err);
    failedReads.push('logs');
  }

  // 5. Fetch Focus Sessions Subcollection (/users/{uid}/focusSessions)
  const focusSessions = [];
  try {
    const sessionsSnap = await getDocs(collection(db, 'users', uid, 'focusSessions'));
    sessionsSnap.forEach(d => focusSessions.push({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn('Export: focus sessions subcollection query failed', err);
    failedReads.push('focus sessions');
  }

  if (failedReads.length > 0) {
    throw new Error(`Could not read: ${failedReads.join(', ')}`);
  }

  // Theme lives in themePreferences (ThemeContext); older documents kept it at the root.
  const themePrefs = rootData.themePreferences || {};

  // Clean internal metadata fields (e.g. lastUpdatedBy)
  const exportPayload = {
    exported_at: new Date().toISOString(),
    user_id: uid,
    profile: {
      email: currentUser.email,
      display_name: currentUser.displayName || null,
      photo_url: currentUser.photoURL || null,
      // The sign-in methods, for example 'password' or 'google.com'
      provider_ids: (currentUser.providerData || []).map(provider => provider.providerId),
      agreed_to_terms: rootData.agreed_to_terms ?? false,
      agreed_to_terms_at: rootData.agreed_to_terms_at ?? null,
      terms_version: rootData.terms_version ?? null,
      theme: themePrefs.currentTheme || rootData.theme || 'oceanic-depths',
      isDarkMode: Boolean(themePrefs.isDarkMode ?? rootData.isDarkMode),
      last_updated: themePrefs.lastUpdated ?? null
    },
    activities: rootData.activities || [],
    goals: rootData.goals || [],
    reminders: rootData.reminders || [],
    schedules: rootData.schedules || {},
    schedule_skipped: rootData.scheduleSkipped || {},
    schedule_patterns: rootData.schedulePatterns || {},
    logs: {
      calendar_logs: rootData.logs || {},
      daily_log_documents: logsSubcollection,
      // Set once the documents above are old copies that the app no longer reads
      migrated_at: rootData.logsMigratedAt ?? null
    },
    notes: {
      daily_notes: dailyNotes,
      general_notes: generalNotes,
      legacy_notes: rootData.notes || [],
      // NoteContext still reads these maps, so whatever is stored in them is exported as it is.
      legacy_daily_notes: rootData.dailyNotes || {},
      legacy_general_notes: rootData.generalNotes || {},
      // Set once legacy_notes holds every note, and the other four are old copies that the app no longer reads
      migrated_at: rootData.notesMigratedAt ?? null
    },
    lists: rootData.lists || [],
    focus_data: rootData.focusData || {},
    focus_logs: rootData.focusLogs || [],
    focus_sessions: focusSessions
  };

  return exportPayload;
}

// One transaction holds at most this many focus sessions
const SESSIONS_PER_WRITE = 400;

function assertReadyForRestore(snap) {
  const root = snap.exists() ? snap.data() : {};
  // Until the notes and logs of older versions are in the user document, what is missing there is not known
  const logsReady = root.logsMigratedAt || Object.keys(root.logs || {}).length > 0;
  if (snap.metadata?.fromCache || !root.notesMigratedAt || !logsReady) {
    throw new RestoreError('Your stored data could not be read completely, so nothing was restored. Check your connection, reload the page and try again.');
  }
  return root;
}

async function storedSessionIds(uid) {
  const snap = await getDocs(collection(db, 'users', uid, 'focusSessions'));
  if (snap.metadata?.fromCache) {
    throw new RestoreError('Your focus sessions could not be read, so nothing was restored. Check your connection and try again.');
  }
  const ids = new Set();
  snap.forEach(d => ids.add(d.id));
  return ids;
}

/** What restoreUserData would add from this export file (see planRestore). Writes nothing. */
export async function previewRestore(file) {
  const { uid, previousUid } = auth.currentUser || {};
  if (!uid) throw new Error('No authenticated user found. Please sign in again.');

  const [snap, sessionIds] = await Promise.all([getDoc(doc(db, 'users', uid)), storedSessionIds(uid)]);
  const root = assertReadyForRestore(snap);
  const plan = planRestore(file, root, sessionIds, uid);
  assertRoomFor(root, plan.fields);
  return { ...plan, isOtherAccount: ![uid, previousUid].includes(file.user_id) };
}

/**
 * Adds what is missing from an export file, and never changes or deletes anything. The profile and consent are left out.
 * The user document comes first, in one step, then the focus sessions. After a failure in between, a second run adds the rest.
 * @returns {Promise<number>} how many items were added
 */
export async function restoreUserData(file) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('No authenticated user found. Please sign in again.');

  const userRef = doc(db, 'users', uid);
  const sessionIds = await storedSessionIds(uid);
  // Planned again inside the transaction, because the data may have changed since the preview
  const plan = await runTransaction(db, async (transaction) => {
    const root = assertReadyForRestore(await transaction.get(userRef));
    const next = planRestore(file, root, sessionIds, uid);
    assertRoomFor(root, next.fields);
    if (Object.keys(next.fields).length > 0) {
      transaction.set(userRef, { ...next.fields, lastUpdated: Date.now(), lastUpdatedBy: 'restore' }, { merge: true });
    }
    return next;
  });

  for (let i = 0; i < plan.sessions.length; i += SESSIONS_PER_WRITE) {
    // A transaction fails without a connection, where a plain write would wait for one
    await runTransaction(db, async (transaction) => {
      plan.sessions.slice(i, i + SESSIONS_PER_WRITE).forEach(({ id, data }) => {
        transaction.set(doc(db, 'users', uid, 'focusSessions', id), data);
      });
    });
  }
  return plan.total;
}
