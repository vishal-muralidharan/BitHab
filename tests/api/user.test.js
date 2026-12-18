import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as firestore from 'firebase/firestore';
import { exportUserData } from '../../src/api/user';

// Every root-document field listed in docs/data-inventory.md section 1.
const rootDoc = {
  agreed_to_terms: true,
  agreed_to_terms_at: '2026-10-24T10:00:00.000Z',
  terms_version: '2026-10-24',
  themePreferences: { currentTheme: 'forest-whisper', isDarkMode: true, lastUpdated: 1700000000000 },
  activities: [{ id: 'a1', name: 'Run', subActivities: [] }],
  goals: [{ id: 'g1', name: 'Read', completed: false, subgoals: [] }],
  reminders: [{ id: 'r1', text: 'Call', date: '2026-12-01', time: '09:00', completed: false, createdAt: 1 }],
  schedules: { '2026-12-01': ['a1'] },
  logs: { '2026-12-01': ['a1'] },
  scheduleSkipped: { '2026-12-02': ['a1'] },
  schedulePatterns: { a1: { type: 'weekly' } },
  notes: [{ id: 'n1', title: 'Legacy', content: 'x' }],
  lists: [{ id: 'l1', title: 'Todo', type: 'todo', items: [] }],
  focusData: { subjects: ['Math'], tasks: ['Homework'], completedTasks: {}, targetDuration: 30 },
  focusLogs: [{ activityId: 'a1', duration: 600 }],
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
  });

  it('throws and names every sub-collection that could not be read', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    firestore.getDocs.mockImplementation(async (ref) => {
      if (ref.path.endsWith('/notes') || ref.path.endsWith('/focusSessions')) throw new Error('permission-denied');
      return { forEach: vi.fn() };
    });

    await expect(exportUserData()).rejects.toThrow('Could not read: notes, focus sessions');
  });

  it('does not export internal metadata', async () => {
    const payload = await exportUserData();

    expect(JSON.stringify(payload)).not.toContain('internal-device-id');
  });
});
