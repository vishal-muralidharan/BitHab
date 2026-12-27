import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';
import { exportUserData, deleteUserAccount } from '../../src/api/user';
import { auth, db } from '../../src/config/supabase';

// Every root-document field listed in docs/data-inventory.md section 2.
const rootDoc = {
  agreed_to_terms: true,
  agreed_to_terms_at: '2026-10-24T10:00:00.000Z',
  terms_version: '2026-10-24',
  themePreferences: { currentTheme: 'forest-whisper', isDarkMode: true, lastUpdated: 1700000000000 },
  activities: [{ id: 'a1', name: 'Run', subActivities: [], archivedAt: 5 }],
  goals: [{ id: 'g1', name: 'Read', completed: false, subgoals: [] }],
  reminders: [{ id: 'r1', text: 'Call', date: '2026-12-01', time: '09:00', completed: false, createdAt: 1, repeat: { type: 'monthly', monthDay: 31 } }],
  schedules: { '2026-12-01': ['a1'] },
  logs: { '2026-12-01': ['a1'] },
  scheduleSkipped: { '2026-12-02': ['a1'] },
  schedulePatterns: { a1: { type: 'weekly', ongoing: true } },
  notes: [{ id: 'n1', title: 'Legacy', content: 'x' }],
  lists: [{ id: 'l1', title: 'Todo', type: 'todo', items: [] }],
  focusData: { subjects: ['Math'], tasks: ['Homework'], completedTasks: {}, targetDuration: 30 },
  focusLogs: [{ activityId: 'a1', duration: 600 }],
  dailyNotes: { '2025-01-02': 'plain text note', '2025-01-03': { note: 'object note', isFavorite: true } },
  generalNotes: { 'old-1': { title: 'Old', content: 'z' } },
  lastUpdatedBy: 'internal-device-id',
};

describe('exportUserData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firestore.getDoc.mockResolvedValue({ exists: () => true, data: () => rootDoc });
    firestore.getDocs.mockResolvedValue({ forEach: vi.fn() });
  });

  it('exports every field of the root document', async () => {
    const payload = await exportUserData();

    expect(payload.profile.agreed_to_terms).toBe(true);
    expect(payload.profile.agreed_to_terms_at).toBe(rootDoc.agreed_to_terms_at);
    expect(payload.profile.terms_version).toBe('2026-10-24');
    expect(payload.activities).toEqual(rootDoc.activities);
    expect(payload.goals).toEqual(rootDoc.goals);
    expect(payload.reminders).toEqual(rootDoc.reminders);
    expect(payload.schedules).toEqual(rootDoc.schedules);
    expect(payload.schedule_skipped).toEqual(rootDoc.scheduleSkipped);
    expect(payload.schedule_patterns).toEqual(rootDoc.schedulePatterns);
    expect(payload.logs.calendar_logs).toEqual(rootDoc.logs);
    expect(payload.notes.legacy_notes).toEqual(rootDoc.notes);
    expect(payload.notes.legacy_daily_notes).toEqual(rootDoc.dailyNotes);
    expect(payload.notes.legacy_general_notes).toEqual(rootDoc.generalNotes);
    expect(payload.lists).toEqual(rootDoc.lists);
    expect(payload.focus_data).toEqual(rootDoc.focusData);
    expect(payload.focus_logs).toEqual(rootDoc.focusLogs);
  });

  it('exports the theme the user actually chose, not the default', async () => {
    const payload = await exportUserData();

    expect(payload.profile.theme).toBe('forest-whisper');
    expect(payload.profile.isDarkMode).toBe(true);
    expect(payload.profile.last_updated).toBe(1700000000000);
  });

  it('falls back to the legacy root theme fields, then to the defaults', async () => {
    firestore.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ theme: 'legacy-theme', isDarkMode: true }),
    });
    expect((await exportUserData()).profile).toMatchObject({ theme: 'legacy-theme', isDarkMode: true });

    firestore.getDoc.mockResolvedValue({ exists: () => false, data: () => undefined });
    const empty = await exportUserData();
    expect(empty.profile).toMatchObject({ theme: 'oceanic-depths', isDarkMode: false, last_updated: null });
    expect(empty.focus_logs).toEqual([]);
    expect(empty.notes).toMatchObject({ legacy_daily_notes: {}, legacy_general_notes: {} });
  });

  it('throws and names every sub-collection that could not be read', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    firestore.getDocs.mockImplementation(async (ref) => {
      if (ref.path.endsWith('/notes') || ref.path.endsWith('/focusSessions')) throw new Error('permission-denied');
      return { forEach: vi.fn() };
    });

    await expect(exportUserData()).rejects.toThrow('Could not read: notes, focus sessions');
  });

  it('exports the account fields the data inventory lists', async () => {
    const original = auth.currentUser;
    auth.currentUser = {
      ...original,
      displayName: 'Test Person',
      photoURL: 'https://example.test/me.png',
      providerData: [{ providerId: 'password' }, { providerId: 'google.com' }],
    };
    try {
      const payload = await exportUserData();

      expect(payload.user_id).toBe('test-user-123');
      expect(payload.profile).toMatchObject({
        email: 'test@bithab.local',
        display_name: 'Test Person',
        photo_url: 'https://example.test/me.png',
        provider_ids: ['password', 'google.com'],
      });
    } finally {
      auth.currentUser = original;
    }
  });

  it('exports null or an empty list for account fields the user does not have', async () => {
    const payload = await exportUserData();

    expect(payload.profile).toMatchObject({ display_name: null, photo_url: null, provider_ids: [] });
  });

  it('exports the documents of every sub-collection', async () => {
    const docs = {
      notes: [['2026-12-01', { content: 'daily', date: '2026-12-01', isFavorite: false }]],
      generalNotes: [['g-1', { title: 'General', content: 'y', isFavorite: true }]],
      logs: [['2026-12-01', { activityIds: ['a1'], completed: ['a1'] }]],
      focusSessions: [['s-1', { userId: 'test-user-123', duration: 25, subject: 'Math', date: '2026-12-01' }]],
    };
    firestore.getDocs.mockImplementation(async (ref) => {
      const name = ref.path.split('/').pop();
      return { forEach: (visit) => (docs[name] || []).forEach(([id, data]) => visit({ id, data: () => data })) };
    });

    const payload = await exportUserData();
    const withIds = (name) => docs[name].map(([id, data]) => ({ id, ...data }));

    expect(payload.notes.daily_notes).toEqual(withIds('notes'));
    expect(payload.notes.general_notes).toEqual(withIds('generalNotes'));
    expect(payload.logs.daily_log_documents).toEqual(withIds('logs'));
    expect(payload.focus_sessions).toEqual(withIds('focusSessions'));
  });

  it('does not export internal metadata', async () => {
    const payload = await exportUserData();

    expect(JSON.stringify(payload)).not.toContain('internal-device-id');
  });
});

describe('deleteUserAccount', () => {
  const original = auth.currentUser;

  beforeEach(() => {
    db.auth = { getSession: vi.fn(async () => ({ data: { session: { access_token: 'fresh-token' } }, error: null })) };
  });

  afterEach(() => {
    auth.currentUser = original;
    delete db.auth;
    vi.unstubAllGlobals();
  });

  const respond = (status, body) => {
    const fetchMock = vi.fn(() => Promise.resolve({
      ok: status < 400,
      status,
      json: () => (body === undefined ? Promise.reject(new Error('not json')) : Promise.resolve(body)),
    }));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };

  it('posts to the delete function with the token of the session', async () => {
    const fetchMock = respond(200, { success: true });

    await expect(deleteUserAccount()).resolves.toEqual({ success: true });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/delete-account');
    expect(options.method).toBe('POST');
    expect(options.headers.Authorization).toBe('Bearer fresh-token');
  });

  it('surfaces the error the server sends', async () => {
    respond(500, { error: 'Server is not configured' });

    await expect(deleteUserAccount()).rejects.toThrow('Server is not configured');
  });

  it('marks a reauth-required answer with a code', async () => {
    respond(401, { error: 'reauth-required' });

    await expect(deleteUserAccount()).rejects.toMatchObject({ code: 'reauth-required' });
  });

  it('reports the status when the error body is not JSON', async () => {
    respond(502);

    await expect(deleteUserAccount()).rejects.toThrow('Server error (502)');
  });

  it('refuses when the session is over and sends nothing', async () => {
    const fetchMock = respond(200, { success: true });
    db.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });

    await expect(deleteUserAccount()).rejects.toThrow('No authenticated user');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses without a signed-in user and sends nothing', async () => {
    const fetchMock = respond(200, { success: true });
    auth.currentUser = null;

    await expect(deleteUserAccount()).rejects.toThrow('No authenticated user');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
