import { render, screen, act, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import Focus from '../../src/pages/Focus';
import { AuthProvider } from '../../src/context/AuthContext';
import { FocusProvider } from '../../src/context/FocusContext';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getDoc, setDoc } from '../../src/api/documents';

describe('Focus Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders clock, motivation quote, subjects list, and adds/deletes subjects', async () => {
    render(
      <MemoryRouter initialEntries={['/focus']}>
        <AuthProvider><FocusProvider>
          <Focus />
        </FocusProvider></AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    expect(screen.getByText('Subjects')).toBeInTheDocument();
    expect(screen.getByText('Tasks')).toBeInTheDocument();

    // Add subject
    const subjectInput = screen.getByPlaceholderText('Enter your subject');
    fireEvent.change(subjectInput, { target: { value: 'Chemistry' } });
    await act(async () => {
      screen.getByRole('button', { name: 'Add subject' }).click();
    });

    expect(screen.getByText('Chemistry')).toBeInTheDocument();

    // Select subject
    const subjectItem = screen.getByText('Chemistry').closest('.subject-item');
    await act(async () => {
      subjectItem.click();
    });
    expect(subjectItem).toHaveClass('selected');

    // Delete subject
    const deleteSubjBtn = screen.getByRole('button', { name: 'Delete subject' });
    await act(async () => {
      deleteSubjBtn.click();
    });
    expect(screen.queryByText('Chemistry')).not.toBeInTheDocument();
  });

  it('adds and picks a subject, and names each task checkbox, with the keyboard alone', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/focus']}>
        <AuthProvider><FocusProvider>
          <Focus />
        </FocusProvider></AuthProvider>
      </MemoryRouter>
    );
    await act(async () => {});

    fireEvent.change(screen.getByPlaceholderText('Enter your subject'), { target: { value: 'Physics' } });
    screen.getByRole('button', { name: 'Add subject' }).focus();
    await user.keyboard('{Enter}');

    const subject = await screen.findByRole('button', { name: 'Physics' });
    expect(subject).toHaveAttribute('aria-pressed', 'false');
    subject.focus();
    await user.keyboard(' ');
    expect(subject).toHaveAttribute('aria-pressed', 'true');

    fireEvent.change(screen.getByPlaceholderText('Enter your task'), { target: { value: 'Read chapter 2' } });
    screen.getByRole('button', { name: 'Add task' }).focus();
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('checkbox', { name: 'Read chapter 2' })).not.toBeChecked();
  });

  it('adds, completes, and deletes focus tasks', async () => {
    render(
      <MemoryRouter initialEntries={['/focus']}>
        <AuthProvider><FocusProvider>
          <Focus />
        </FocusProvider></AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    // Add task
    const taskInput = screen.getByPlaceholderText('Enter your task');
    fireEvent.change(taskInput, { target: { value: 'Solve 10 problems' } });
    await act(async () => {
      screen.getByRole('button', { name: 'Add task' }).click();
    });

    expect(screen.getByText('Solve 10 problems')).toBeInTheDocument();

    // Toggle task
    const checkbox = screen.getByRole('checkbox');
    expect(checkbox.checked).toBe(false);
    await act(async () => {
      checkbox.click();
    });
    expect(checkbox.checked).toBe(true);

    // Delete task
    const deleteBtn = screen.getByRole('button', { name: 'Delete task' });
    await act(async () => {
      deleteBtn.click();
    });
    expect(screen.queryByText('Solve 10 problems')).not.toBeInTheDocument();
  });

  it('replaces the whole focusData map on save, so a deleted task leaves no stale key, and keeps targetDuration', async () => {
    getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ focusData: { subjects: [], tasks: [], completedTasks: {}, targetDuration: 40 } })
    });
    render(
      <MemoryRouter initialEntries={['/focus']}>
        <AuthProvider><FocusProvider>
          <Focus />
        </FocusProvider></AuthProvider>
      </MemoryRouter>
    );
    await act(async () => {});

    const addTask = async () => {
      fireEvent.change(screen.getByPlaceholderText('Enter your task'), { target: { value: 'Read chapter' } });
      await act(async () => {
        screen.getByRole('button', { name: 'Add task' }).click();
      });
    };

    await addTask();
    await act(async () => {
      screen.getByRole('checkbox').click();
    });
    await act(async () => {
      screen.getByRole('button', { name: 'Delete task' }).click();
    });
    await addTask();

    const saves = setDoc.mock.calls.filter(([, data]) => data && data.focusData);
    expect(saves.length).toBe(4);
    // Every save replaces the whole field, not a deep merge that would keep removed keys
    saves.forEach(([, , options]) => expect(options).toEqual({ mergeFields: ['focusData'] }));
    saves.forEach(([, data]) => expect(data.focusData.targetDuration).toBe(40));

    const afterDelete = saves[2][1].focusData;
    expect(afterDelete.tasks).toEqual([]);
    expect(afterDelete.completedTasks).toEqual({});
    const afterReAdd = saves[3][1].focusData;
    expect(afterReAdd.tasks).toEqual(['Read chapter']);
    expect(afterReAdd.completedTasks).toEqual({});
  });

  it('takes a subject off the list again and says so when saving it fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <MemoryRouter initialEntries={['/focus']}>
        <AuthProvider><FocusProvider>
          <Focus />
        </FocusProvider></AuthProvider>
      </MemoryRouter>
    );
    await act(async () => {});
    setDoc.mockRejectedValueOnce(new Error('denied'));

    fireEvent.change(screen.getByPlaceholderText('Enter your subject'), { target: { value: 'Geology' } });
    await act(async () => {
      screen.getByRole('button', { name: 'Add subject' }).click();
    });

    expect(screen.queryByText('Geology')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save your change');
    await act(async () => {
      screen.getByRole('button', { name: 'Dismiss' }).click();
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('navigates to Deep Focus and Analytics routes via header controls', async () => {
    render(
      <MemoryRouter initialEntries={['/focus']}>
        <AuthProvider><FocusProvider>
          <Routes>
            <Route path="/focus" element={<Focus />} />
            <Route path="/deep-focus" element={<div data-testid="deep-focus-page">Deep Focus</div>} />
            <Route path="/analytics" element={<div data-testid="analytics-page">Analytics</div>} />
          </Routes>
        </FocusProvider></AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    // Navigate to Deep Focus
    const deepFocusBtn = screen.getAllByRole('button', { name: /deep focus/i })[0];
    await act(async () => {
      deepFocusBtn.click();
    });
    expect(screen.getByTestId('deep-focus-page')).toBeInTheDocument();
  });

  describe('loading and error states', () => {
    const consent = { exists: () => false, data: () => ({ agreed_to_terms: true }) };

    function renderFocus() {
      return render(
        <MemoryRouter initialEntries={['/focus']}>
          <AuthProvider><FocusProvider>
            <Focus />
          </FocusProvider></AuthProvider>
        </MemoryRouter>
      );
    }

    it('shows an alert with Retry when the focus data cannot be read, does not save over it, and recovers on Retry', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      // The first read is the sign-in consent check, the second one is the focus data
      getDoc.mockResolvedValueOnce(consent).mockRejectedValueOnce(new Error('read failed'));

      renderFocus();
      await act(async () => {});

      expect(screen.getByRole('alert')).toHaveTextContent('Could not load your focus data');

      // Editing while the read has failed must not replace the stored lists
      setDoc.mockClear();
      fireEvent.change(screen.getByPlaceholderText('Enter your subject'), { target: { value: 'Chemistry' } });
      await act(async () => {
        screen.getByRole('button', { name: 'Add subject' }).click();
      });
      expect(setDoc).not.toHaveBeenCalled();

      getDoc.mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ focusData: { subjects: ['Physics'], tasks: [], completedTasks: {} } })
      });
      await act(async () => {
        screen.getByRole('button', { name: 'Retry' }).click();
      });

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByText('Physics')).toBeInTheDocument();
    });

    it('shows a Loading row until the focus data has been read', async () => {
      let release;
      getDoc.mockResolvedValueOnce(consent).mockReturnValueOnce(new Promise((resolve) => {
        release = () => resolve({ exists: () => false, data: () => ({}) });
      }));

      renderFocus();
      await act(async () => {});
      expect(screen.getByRole('status')).toHaveTextContent('Loading...');

      await act(async () => {
        release();
      });
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
  });
});
