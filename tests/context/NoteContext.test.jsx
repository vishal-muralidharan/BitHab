import { useEffect } from 'react';
import { render, screen, act } from '@testing-library/react';
import { NoteProvider, useNotes } from '../../src/context/NoteContext';
import { AuthProvider } from '../../src/context/AuthContext';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';

function NoteConsumer() {
  const { 
    notes, 
    addNote, 
    updateNote, 
    deleteNote, 
    toggleFavorite 
  } = useNotes();

  return (
    <div>
      <div data-testid="notes-count">{notes.length}</div>
      <ul>
        {notes.map(n => (
          <li key={n.id} data-testid={`note-${n.id}`}>
            <span data-testid={`note-title-${n.id}`}>{n.title}</span>
            <span data-testid={`note-content-${n.id}`}>{n.content}</span>
            <span data-testid={`note-type-${n.id}`}>{n.type}</span>
            <span data-testid={`note-fav-${n.id}`}>{n.favorite ? 'starred' : 'unstarred'}</span>
            <button onClick={() => toggleFavorite(n.id)}>Toggle Star</button>
            <button onClick={() => updateNote(n.id, { content: 'Updated Note Content' })}>Update Content</button>
            <button onClick={() => deleteNote(n.id)}>Delete Note</button>
          </li>
        ))}
      </ul>
      <button onClick={() => addNote('Ideas for Project', 'Build clean tests', 'general')}>Add General Note</button>
      <button onClick={() => addNote('2026-10-23', 'Daily standup notes', 'daily')}>Add Daily Note</button>
    </div>
  );
}

describe('NoteContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('manages notes lifecycle: daily vs general notes, editing, starring, and deletion', async () => {
    render(
      <AuthProvider>
        <NoteProvider>
          <NoteConsumer />
        </NoteProvider>
      </AuthProvider>
    );

    expect(screen.getByTestId('notes-count')).toHaveTextContent('0');
    // Changes are refused until the stored notes are read
    await act(async () => {});

    // Add general note
    await act(async () => {
      screen.getByText('Add General Note').click();
    });
    expect(screen.getByTestId('notes-count')).toHaveTextContent('1');
    expect(screen.getByText('Ideas for Project')).toBeInTheDocument();
    expect(screen.getByText('Build clean tests')).toBeInTheDocument();
    expect(screen.getByText('general')).toBeInTheDocument();
    expect(screen.getByText('unstarred')).toBeInTheDocument();

    // Toggle favorite
    await act(async () => {
      screen.getByText('Toggle Star').click();
    });
    expect(screen.getByText('starred')).toBeInTheDocument();

    // Update note content
    await act(async () => {
      screen.getByText('Update Content').click();
    });
    expect(screen.getByText('Updated Note Content')).toBeInTheDocument();

    // Add daily note
    await act(async () => {
      screen.getByText('Add Daily Note').click();
    });
    expect(screen.getByTestId('notes-count')).toHaveTextContent('2');
    expect(screen.getByText('Daily standup notes')).toBeInTheDocument();

    // Delete note
    await act(async () => {
      screen.getAllByText('Delete Note')[0].click();
    });
    expect(screen.getByTestId('notes-count')).toHaveTextContent('1');
  });

  it('normalizes legacy notes with legacy "note" field and "isFavorite" boolean', async () => {
    const legacyNote = {
      id: 'legacy_note_1',
      title: 'Old Journal',
      note: 'Ancient thoughts from 2025',
      isFavorite: true,
      type: 'daily'
    };

    vi.spyOn(firestore, 'getDoc')
      .mockResolvedValueOnce({ exists: () => false, data: () => ({ agreed_to_terms: true }) })
      .mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        notes: [legacyNote]
      })
    });

    render(
      <AuthProvider>
        <NoteProvider>
          <NoteConsumer />
        </NoteProvider>
      </AuthProvider>
    );

    await act(async () => {});

    expect(screen.getByTestId('notes-count')).toHaveTextContent('1');
    expect(screen.getByText('Old Journal')).toBeInTheDocument();
    expect(screen.getByText('Ancient thoughts from 2025')).toBeInTheDocument();
    expect(screen.getByText('starred')).toBeInTheDocument();
  });

  it('supports legacy object map notes format and real-time snapshot sync', async () => {
    let snapshotListener;
    vi.spyOn(firestore, 'onSnapshot').mockImplementationOnce((ref, callback) => {
      snapshotListener = callback;
      return vi.fn();
    });

    render(
      <AuthProvider>
        <NoteProvider>
          <NoteConsumer />
        </NoteProvider>
      </AuthProvider>
    );

    // Simulate real-time snapshot coming in with legacy map notes
    await act(async () => {
      if (snapshotListener) {
        snapshotListener({
          exists: () => true,
          data: () => ({
            notes: {
              '2026-10-24': 'Today note from legacy map',
              '2026-10-25': 'Tomorrow note from legacy map'
            }
          })
        });
      }
    });

    expect(screen.getByTestId('notes-count')).toHaveTextContent('2');
    expect(screen.getByText('Today note from legacy map')).toBeInTheDocument();
    expect(screen.getByText('Tomorrow note from legacy map')).toBeInTheDocument();
  });

  it('loads notes from legacy daily and general subcollections and synchronizes them', async () => {
    vi.spyOn(firestore, 'getDocs').mockImplementation((col) => {
      const path = col.path || '';
      if (path.includes('generalNotes')) {
        return Promise.resolve({
          empty: false,
          forEach: (cb) => {
            cb({
              id: 'gen_note_1',
              data: () => ({
                title: 'General Idea',
                content: 'Brainstorming notes from subcollection',
                type: 'general',
                favorite: true
              })
            });
          }
        });
      }
      if (path.includes('notes')) {
        return Promise.resolve({
          empty: false,
          forEach: (cb) => {
            cb({
              id: '2026-10-24',
              data: () => ({
                note: 'Daily journal from subcollection',
                date: '2026-10-24',
                favorite: false
              })
            });
          }
        });
      }
      return Promise.resolve({ empty: true, forEach: vi.fn() });
    });

    render(
      <AuthProvider>
        <NoteProvider>
          <NoteConsumer />
        </NoteProvider>
      </AuthProvider>
    );

    await act(async () => {});

    expect(screen.getByTestId('notes-count')).toHaveTextContent('2');
    expect(screen.getByText('General Idea')).toBeInTheDocument();
    expect(screen.getByText('Brainstorming notes from subcollection')).toBeInTheDocument();
    expect(screen.getByText('Daily journal from subcollection')).toBeInTheDocument();
  });

  it('writes only the changed note when one of 50 notes is edited', async () => {
    const stored = Array.from({ length: 50 }, (_, i) => ({
      id: 'general_' + i,
      type: 'general',
      title: 'Note ' + i,
      content: 'Body ' + i,
      favorite: false,
      isFavorite: false,
      createdAt: 1000 + i,
      updatedAt: 2000 + i
    }));

    // Earlier tests leave sub-collection results behind; start this one with none.
    firestore.getDocs.mockResolvedValue({ docs: [], empty: true, forEach: vi.fn() });
    vi.spyOn(firestore, 'getDoc')
      .mockResolvedValueOnce({ exists: () => false, data: () => ({ agreed_to_terms: true }) })
      .mockResolvedValueOnce({ exists: () => true, data: () => ({ notes: stored }) });

    render(
      <AuthProvider>
        <NoteProvider>
          <NoteConsumer />
        </NoteProvider>
      </AuthProvider>
    );
    await act(async () => {});
    expect(screen.getByTestId('notes-count')).toHaveTextContent('50');

    firestore.setDoc.mockClear();
    await act(async () => {
      screen.getAllByText('Update Content')[0].click();
    });

    // One write for the notes array on the user document, one for the changed note's sub-collection document
    expect(firestore.setDoc.mock.calls.length).toBeLessThanOrEqual(2);

    // The notes array keeps updatedAt of every note that did not change
    const rootWrite = firestore.setDoc.mock.calls.find(([, data]) => Array.isArray(data.notes));
    const written = rootWrite[1].notes;
    expect(written).toHaveLength(50);
    const changed = written.filter(n => n.content === 'Updated Note Content');
    expect(changed).toHaveLength(1);
    const unchanged = written.filter(n => n.content !== 'Updated Note Content');
    unchanged.forEach(n => {
      expect(n.updatedAt).toBe(stored.find(o => o.id === n.id).updatedAt);
    });
  });

  it('rejects a 950000-byte write before setDoc is called, rolls back and reports the storage message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let ctx;
    function Capture() {
      const value = useNotes();
      useEffect(() => {
        ctx = value;
      });
      return null;
    }
    render(
      <AuthProvider>
        <NoteProvider>
          <Capture />
        </NoteProvider>
      </AuthProvider>
    );
    await act(async () => {});
    firestore.setDoc.mockClear();

    let caught;
    await act(async () => {
      try {
        await ctx.addNote('Big note', 'x'.repeat(950000), 'general');
      } catch (err) {
        caught = err;
      }
    });

    expect(caught?.code).toBe('storage-limit');
    expect(firestore.setDoc).not.toHaveBeenCalled();
    expect(ctx.notes).toHaveLength(0);
    expect(ctx.error).toContain('almost at the storage limit');
  });

  it.each([
    ['Asia/Kolkata', 0, 30],
    ['America/Los_Angeles', 23, 30]
  ])('dates a new daily note with the local day in %s', async (zone, hour, minute) => {
    vi.stubEnv('TZ', zone);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 14, hour, minute));
    let api;
    function Probe() {
      const value = useNotes();
      useEffect(() => { api = value; });
      return null;
    }
    render(
      <AuthProvider>
        <NoteProvider>
          <Probe />
        </NoteProvider>
      </AuthProvider>
    );
    await act(async () => {});

    await act(async () => { await api.addNote(undefined, 'Late night', 'daily'); });

    expect(api.notes.find(n => n.content === 'Late night').date).toBe('2026-01-14');
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
});
