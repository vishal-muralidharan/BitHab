import { render, screen, act, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Notes from '../../src/pages/Notes';
import { NoteProvider } from '../../src/context/NoteContext';
import { AuthProvider } from '../../src/context/AuthContext';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as firestore from '../../src/api/documents';

describe('Notes Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders notes page, creates a daily note, and edits note content', async () => {
    render(
      <MemoryRouter initialEntries={['/notes']}>
        <AuthProvider>
          <NoteProvider>
            <Notes />
          </NoteProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    expect(screen.getByRole('heading', { level: 1, name: 'Notes' })).toBeInTheDocument();
    expect(screen.getByText('No daily notes yet. Click "New Note" to create one')).toBeInTheDocument();

    // Create daily note
    await act(async () => {
      screen.getByRole('button', { name: /New Note/i }).click();
    });

    const textarea = screen.getByPlaceholderText('Write your note here');
    expect(textarea).toBeInTheDocument();

    await act(async () => {
      fireEvent.change(textarea, { target: { value: 'Finished daily goals and reviewed tasks' } });
    });
    expect(textarea.value).toBe('Finished daily goals and reviewed tasks');
  });

  it('switches between Daily and General notes tabs and filters favorites', async () => {
    render(
      <MemoryRouter initialEntries={['/notes']}>
        <AuthProvider>
          <NoteProvider>
            <Notes />
          </NoteProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    // Switch to General tab
    const generalTab = screen.getByRole('button', { name: /General/i });
    await act(async () => {
      generalTab.click();
    });

    expect(screen.getByText('No general notes yet. Click "New Note" to create one')).toBeInTheDocument();

    // Create a general note
    await act(async () => {
      screen.getByRole('button', { name: /New Note/i }).click();
    });

    const titleInput = screen.getByDisplayValue('Untitled Note');
    await act(async () => {
      fireEvent.change(titleInput, { target: { value: 'Project Roadmap' } });
    });

    // Star/Favorite note
    const favBtn = screen.getByTitle('Toggle favorite');
    await act(async () => {
      favBtn.click();
    });

    // Filter by Favorites
    const favoritesFilter = screen.getByRole('button', { name: /Favorites/i });
    await act(async () => {
      favoritesFilter.click();
    });

    expect(screen.getByDisplayValue('Project Roadmap')).toBeInTheDocument();
  });

  it('deletes note with confirmation modal', async () => {
    render(
      <MemoryRouter initialEntries={['/notes']}>
        <AuthProvider>
          <NoteProvider>
            <Notes />
          </NoteProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    // Add note
    await act(async () => {
      screen.getByRole('button', { name: /New Note/i }).click();
    });

    const deleteBtn = screen.getByTitle('Delete note');
    await act(async () => {
      deleteBtn.click();
    });

    expect(screen.getByText(/Are you sure you want to delete/i)).toBeInTheDocument();

    await act(async () => {
      screen.getByRole('button', { name: 'Yes' }).click();
    });

    expect(screen.queryByPlaceholderText('Write your note here')).not.toBeInTheDocument();
  });

  it('uses CSS grid class layout without broken inline grid style and renders single compact date control for daily notes', async () => {
    render(
      <MemoryRouter initialEntries={['/notes']}>
        <AuthProvider>
          <NoteProvider>
            <Notes />
          </NoteProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    await act(async () => {
      screen.getByRole('button', { name: /New Note/i }).click();
    });

    const notesGrid = document.getElementById('notes-grid');
    expect(notesGrid).toBeInTheDocument();
    expect(notesGrid.style.display).toBe('');

    const dateInput = screen.getByLabelText('Note date');
    expect(dateInput).toBeInTheDocument();

    await act(async () => {
      fireEvent.change(dateInput, { target: { value: '2025-09-26' } });
    });

    expect(screen.getByText('Sep 26, 2025')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Toggle favorite' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete note' })).toBeInTheDocument();
  });

  describe('with stored daily notes', () => {
    const daily = (date, content, more) => ({ id: `n_${date}`, type: 'daily', title: date, date, content, favorite: false, ...more });
    const noteWrites = () => firestore.setDoc.mock.calls.filter(([, data]) => Array.isArray(data?.notes));

    async function renderWith(notes) {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 0, 20, 10, 0));
      firestore.getDoc
        .mockResolvedValueOnce({ exists: () => true, data: () => ({ agreed_to_terms: true }) })
        .mockResolvedValueOnce({ exists: () => true, data: () => ({ notes }) });
      render(
        <MemoryRouter initialEntries={['/notes']}>
          <AuthProvider>
            <NoteProvider>
              <Notes />
            </NoteProvider>
          </AuthProvider>
        </MemoryRouter>
      );
      await act(async () => {});
      firestore.setDoc.mockClear();
    }

    it('opens the note of today instead of storing a second one, also when the filter hides it', async () => {
      await renderWith([daily('2026-01-19', 'Yesterday', { favorite: true }), daily('2026-01-20', 'Today')]);
      fireEvent.click(screen.getByRole('button', { name: 'Favorites' }));
      expect(screen.queryByDisplayValue('Today')).not.toBeInTheDocument();

      await act(async () => { fireEvent.click(screen.getByRole('button', { name: /New Note/ })); });

      expect(screen.getByDisplayValue('Today')).toHaveFocus();
      expect(screen.getAllByLabelText('Note date')).toHaveLength(2);
      expect(firestore.setDoc).not.toHaveBeenCalled();
    });

    it('says so when a note is moved to a day that has one, and keeps its date', async () => {
      await renderWith([daily('2026-01-19', 'Yesterday'), daily('2026-01-20', 'Today')]);
      const input = screen.getAllByLabelText('Note date')[0];

      fireEvent.change(input, { target: { value: '2026-01-20' } });
      await act(async () => { fireEvent.blur(input); });

      expect(screen.getByRole('alert')).toHaveTextContent('That day already has a note, so this one was not moved.');
      expect(screen.getAllByLabelText('Note date').map(el => el.value)).toEqual(['2026-01-19', '2026-01-20']);
      expect(firestore.setDoc).not.toHaveBeenCalled();
    });

    it('can type a date that passes through a taken day, and saves only the last one', async () => {
      await renderWith([daily('2026-01-01', 'New year'), daily('2026-01-20', 'Today')]);
      const input = screen.getAllByLabelText('Note date')[1];

      // Chrome reports an empty date after a leading zero; the box must not jump back meanwhile
      fireEvent.change(input, { target: { value: '' } });
      expect(input.value).toBe('');
      fireEvent.change(input, { target: { value: '2026-01-01' } });
      act(() => { vi.advanceTimersByTime(300); });
      fireEvent.change(input, { target: { value: '2026-01-15' } });
      await act(async () => { vi.advanceTimersByTime(800); });

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(noteWrites()).toHaveLength(1);
      expect(noteWrites()[0][1].notes.map(n => n.date)).toEqual(['2026-01-01', '2026-01-15']);
    });

    it('ignores an emptied date', async () => {
      await renderWith([daily('2026-01-19', 'Yesterday')]);
      const input = screen.getByLabelText('Note date');

      fireEvent.change(input, { target: { value: '' } });
      await act(async () => { fireEvent.blur(input); vi.advanceTimersByTime(800); });

      expect(firestore.setDoc).not.toHaveBeenCalled();
      expect(input.value).toBe('2026-01-19');
    });

    it('saves a pending date when the page is left', async () => {
      await renderWith([daily('2026-01-19', 'Yesterday')]);
      fireEvent.change(screen.getByLabelText('Note date'), { target: { value: '2026-01-10' } });

      await act(async () => { cleanup(); });

      expect(noteWrites()[0][1].notes[0].date).toBe('2026-01-10');
    });
  });

  it('debounces saves for 800ms, preserves trailing spaces, and keeps text when setDoc never resolves', async () => {
    vi.useFakeTimers();
    const setDocSpy = vi.spyOn(firestore, 'setDoc');

    render(
      <MemoryRouter initialEntries={['/notes']}>
        <AuthProvider>
          <NoteProvider>
            <Notes />
          </NoteProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    await act(async () => {
      screen.getByRole('button', { name: /New Note/i }).click();
    });

    setDocSpy.mockClear();
    // Simulate offline / never-resolving Firestore write
    setDocSpy.mockImplementation(() => new Promise(() => {}));

    const textarea = screen.getByPlaceholderText('Write your note here');

    await act(async () => {
      fireEvent.change(textarea, { target: { value: 'hello ' } });
    });
    expect(textarea.value).toBe('hello ');

    await act(async () => {
      vi.advanceTimersByTime(400);
    });
    expect(setDocSpy).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.change(textarea, { target: { value: 'hello world ' } });
    });
    expect(textarea.value).toBe('hello world ');

    await act(async () => {
      vi.advanceTimersByTime(799);
    });
    expect(setDocSpy).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(1);
    });

    const rootSaves = setDocSpy.mock.calls.filter(
      ([ref]) => ref?.path === 'users/test-user-123'
    );
    expect(rootSaves).toHaveLength(1);
    expect(rootSaves[0][1].notes[0].content).toBe('hello world ');
    expect(textarea.value).toBe('hello world ');
  });

  it('flushes pending draft on blur and unmount without duplicate saves', async () => {
    vi.useFakeTimers();
    const setDocSpy = vi.spyOn(firestore, 'setDoc');

    const { unmount } = render(
      <MemoryRouter initialEntries={['/notes']}>
        <AuthProvider>
          <NoteProvider>
            <Notes />
          </NoteProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    await act(async () => {
      screen.getByRole('button', { name: /New Note/i }).click();
    });

    setDocSpy.mockClear();
    const textarea = screen.getByPlaceholderText('Write your note here');

    await act(async () => {
      fireEvent.change(textarea, { target: { value: 'blur flush ' } });
    });
    expect(setDocSpy).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.blur(textarea);
    });

    const rootSavesAfterBlur = setDocSpy.mock.calls.filter(
      ([ref]) => ref?.path === 'users/test-user-123'
    );
    expect(rootSavesAfterBlur).toHaveLength(1);
    expect(rootSavesAfterBlur[0][1].notes[0].content).toBe('blur flush ');

    // Advancing timers past 800ms should not trigger a duplicate save
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    const rootSavesAfterTimer = setDocSpy.mock.calls.filter(
      ([ref]) => ref?.path === 'users/test-user-123'
    );
    expect(rootSavesAfterTimer).toHaveLength(1);

    // Edit again and unmount before debounce expires
    setDocSpy.mockClear();
    await act(async () => {
      fireEvent.change(textarea, { target: { value: 'unmount flush ' } });
    });
    await act(async () => {
      unmount();
    });

    const rootSavesAfterUnmount = setDocSpy.mock.calls.filter(
      ([ref]) => ref?.path === 'users/test-user-123'
    );
    expect(rootSavesAfterUnmount).toHaveLength(1);
    expect(rootSavesAfterUnmount[0][1].notes[0].content).toBe('unmount flush ');
  });

  it('rolls back optimistic update and shows a visible error message when save fails', async () => {
    vi.useFakeTimers();
    const setDocSpy = vi.spyOn(firestore, 'setDoc');
    const consoleErrSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <MemoryRouter initialEntries={['/notes']}>
        <AuthProvider>
          <NoteProvider>
            <Notes />
          </NoteProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    await act(async () => {
      screen.getByRole('button', { name: /New Note/i }).click();
    });

    const textarea = screen.getByPlaceholderText('Write your note here');
    await act(async () => {
      fireEvent.change(textarea, { target: { value: 'Saved content' } });
      vi.advanceTimersByTime(800);
    });
    expect(textarea.value).toBe('Saved content');

    setDocSpy.mockRejectedValueOnce(new Error('Network offline'));

    await act(async () => {
      fireEvent.change(textarea, { target: { value: 'Unsaved failed edit' } });
      vi.advanceTimersByTime(800);
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/Failed to save note/i);
    expect(textarea.value).toBe('Saved content');
    consoleErrSpy.mockRestore();
  });

  it('closes the dialog and shows an alert when deleting a note fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <MemoryRouter initialEntries={['/notes']}>
        <AuthProvider>
          <NoteProvider>
            <Notes />
          </NoteProvider>
        </AuthProvider>
      </MemoryRouter>
    );
    await act(async () => {});

    await act(async () => {
      screen.getByRole('button', { name: /New Note/i }).click();
    });
    await act(async () => {
      screen.getByTitle('Delete note').click();
    });
    firestore.setDoc.mockRejectedValueOnce(new Error('write failed'));
    await act(async () => {
      screen.getByRole('button', { name: 'Yes' }).click();
    });

    expect(screen.queryByText(/Are you sure you want to delete/i)).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to delete note. Please try again.');
  });
});
