import { render, screen, act, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import DeepFocus from '../../src/pages/DeepFocus';
import { AuthProvider } from '../../src/context/AuthContext';
import { FocusProvider } from '../../src/context/FocusContext';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { addDoc, setDoc, getDoc, onSnapshot } from '../../src/api/documents';

describe('DeepFocus Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders countdown timer, controls, and handles start, pause, and reset', async () => {
    render(
      <MemoryRouter initialEntries={['/deep-focus']}>
        <AuthProvider><FocusProvider>
          <DeepFocus />
        </FocusProvider></AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    expect(screen.getByText('Deep Work Session')).toBeInTheDocument();
    expect(screen.getByText('25:00')).toBeInTheDocument();

    const primaryBtn = document.getElementById('deep-primary-btn');
    const secondaryBtn = document.getElementById('deep-secondary-btn');

    expect(primaryBtn).toHaveTextContent('START');
    expect(secondaryBtn).toBeDisabled();

    // Start timer
    await act(async () => {
      primaryBtn.click();
    });

    expect(primaryBtn).toHaveTextContent('PAUSE');
    expect(secondaryBtn).not.toBeDisabled();
    expect(secondaryBtn).toHaveTextContent('STOP');

    // Pause timer
    await act(async () => {
      primaryBtn.click();
    });

    expect(primaryBtn).toHaveTextContent('RESUME');
    expect(secondaryBtn).toHaveTextContent('RESET');

    // Reset timer
    await act(async () => {
      secondaryBtn.click();
    });

    expect(primaryBtn).toHaveTextContent('START');
  });

  it('updates and saves target duration', async () => {
    render(
      <MemoryRouter initialEntries={['/deep-focus']}>
        <AuthProvider><FocusProvider>
          <DeepFocus />
        </FocusProvider></AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    const minInput = document.getElementById('target-minutes');
    expect(minInput).toBeInTheDocument();

    fireEvent.change(minInput, { target: { value: '45' } });

    const saveBtn = document.getElementById('save-target');
    await act(async () => {
      saveBtn.click();
    });

    expect(screen.getByText('45:00')).toBeInTheDocument();
  });

  it('shows the stored target, and says so when saving a new one fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { getDoc } = await import('../../src/api/documents');
    getDoc
      .mockResolvedValueOnce({ exists: () => false, data: () => ({ agreed_to_terms: true }) })
      .mockResolvedValueOnce({ exists: () => true, data: () => ({ focusData: { targetDuration: 40 } }) });

    render(
      <MemoryRouter initialEntries={['/deep-focus']}>
        <AuthProvider><FocusProvider>
          <DeepFocus />
        </FocusProvider></AuthProvider>
      </MemoryRouter>
    );
    await act(async () => {});
    expect(screen.getByText('40:00')).toBeInTheDocument();

    setDoc.mockRejectedValueOnce(new Error('denied'));
    fireEvent.change(document.getElementById('target-minutes'), { target: { value: '45' } });
    await act(async () => {
      document.getElementById('save-target').click();
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Could not save your target time');
    expect(screen.getByText('40:00')).toBeInTheDocument();
  });

  it('shows the completion notice in a dialog that Escape closes, recording the session once', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    try {
      render(
        <MemoryRouter initialEntries={['/deep-focus']}>
          <AuthProvider><FocusProvider>
            <DeepFocus />
          </FocusProvider></AuthProvider>
        </MemoryRouter>
      );
      await act(async () => {});
      await act(async () => {
        document.getElementById('deep-primary-btn').click();
      });
      await act(async () => {
        vi.advanceTimersByTime(25 * 60 * 1000 + 1000);
      });

      const dialog = screen.getByRole('dialog', { name: 'Deep Work Session Completed!' });
      expect(screen.getByRole('button', { name: 'OK' })).toHaveFocus();

      fireEvent.keyDown(dialog, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(addDoc).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('navigates back to /focus when exit button is clicked', async () => {
    render(
      <MemoryRouter initialEntries={['/deep-focus']}>
        <AuthProvider><FocusProvider>
          <Routes>
            <Route path="/deep-focus" element={<DeepFocus />} />
            <Route path="/focus" element={<div data-testid="focus-page">Focus Page</div>} />
          </Routes>
        </FocusProvider></AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    const exitBtn = screen.getByRole('link', { name: 'Exit deep focus' });
    await act(async () => {
      exitBtn.click();
    });

    expect(screen.getByTestId('focus-page')).toBeInTheDocument();
  });

  it('renders subjects and incomplete tasks when focusData exists', async () => {
    const { getDoc } = await import('../../src/api/documents');
    getDoc
      .mockResolvedValueOnce({ exists: () => false, data: () => ({ agreed_to_terms: true }) })
      .mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        focusData: {
          subjects: ['Mathematics', 'Computer Science'],
          tasks: ['Finish Calculus Assignment', 'Review Codebase'],
          completedTasks: { 'Finish Calculus Assignment': true },
          targetDuration: 30
        }
      })
    });

    render(
      <MemoryRouter initialEntries={['/deep-focus']}>
        <AuthProvider><FocusProvider>
          <DeepFocus />
        </FocusProvider></AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    expect(screen.getByText('Mathematics')).toBeInTheDocument();
    expect(screen.getByText('Computer Science')).toBeInTheDocument();
    expect(screen.getByText('Review Codebase')).toBeInTheDocument();
    expect(screen.queryByText('Finish Calculus Assignment')).not.toBeInTheDocument();
  });

  it('displays compulsory fullscreen enforcement overlay when not in fullscreen and handles enter fullscreen', async () => {
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: null
    });

    render(
      <MemoryRouter initialEntries={['/deep-focus']}>
        <AuthProvider><FocusProvider>
          <DeepFocus />
        </FocusProvider></AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    const prompt = document.getElementById('fullscreen-prompt');
    expect(prompt).toBeInTheDocument();
    expect(screen.getByText('Fullscreen Mode Required')).toBeInTheDocument();

    const enterBtn = document.getElementById('enter-fullscreen-btn');
    expect(enterBtn).toBeInTheDocument();

    await act(async () => {
      enterBtn.click();
    });

    expect(document.documentElement.requestFullscreen).toHaveBeenCalled();
  });

  it('runs and saves a session without the overlay when the browser has no fullscreen', async () => {
    const { requestFullscreen } = document.documentElement;
    delete document.documentElement.requestFullscreen;
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    try {
      render(
        <MemoryRouter initialEntries={['/deep-focus']}>
          <AuthProvider><FocusProvider>
            <DeepFocus />
          </FocusProvider></AuthProvider>
        </MemoryRouter>
      );
      await act(async () => {});

      expect(document.getElementById('fullscreen-prompt')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /fullscreen/i })).not.toBeInTheDocument();

      await act(async () => { screen.getByRole('button', { name: /START/ }).click(); });
      await act(async () => { vi.advanceTimersByTime(60000); });
      await act(async () => { screen.getByRole('button', { name: /STOP/ }).click(); });

      expect(addDoc).toHaveBeenCalledTimes(1);
      expect(addDoc.mock.calls[0][1]).toMatchObject({ duration: 1, completed: false });
    } finally {
      vi.useRealTimers();
      document.documentElement.requestFullscreen = requestFullscreen;
    }
  });

  it('pauses running timer when fullscreen is exited', async () => {
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: document.documentElement
    });

    render(
      <MemoryRouter initialEntries={['/deep-focus']}>
        <AuthProvider><FocusProvider>
          <DeepFocus />
        </FocusProvider></AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    expect(document.getElementById('fullscreen-prompt')).toBeNull();

    const primaryBtn = document.getElementById('deep-primary-btn');
    await act(async () => {
      primaryBtn.click();
    });
    expect(primaryBtn).toHaveTextContent('PAUSE');

    await act(async () => {
      Object.defineProperty(document, 'fullscreenElement', {
        configurable: true,
        value: null
      });
      document.dispatchEvent(new Event('fullscreenchange'));
    });

    expect(primaryBtn).toHaveTextContent('RESUME');
    expect(document.getElementById('fullscreen-prompt')).toBeInTheDocument();
  });

  describe('the Space shortcut', () => {
    async function open() {
      render(
        <MemoryRouter initialEntries={['/deep-focus']}>
          <AuthProvider><FocusProvider>
            <DeepFocus />
          </FocusProvider></AuthProvider>
        </MemoryRouter>
      );
      await act(async () => {});
      return document.getElementById('deep-primary-btn');
    }
    const pressSpace = (target) => act(async () => { fireEvent.keyDown(target, { key: ' ' }); });

    it('starts the timer from the page itself', async () => {
      const primary = await open();
      await pressSpace(document.body);

      expect(primary).toHaveTextContent('PAUSE');
    });

    it('leaves a focused button to the button', async () => {
      const primary = await open();
      await pressSpace(primary);

      expect(primary).toHaveTextContent('START');
    });

    it('leaves a focused link alone', async () => {
      const primary = await open();
      await pressSpace(document.querySelector('a[href]'));

      expect(primary).toHaveTextContent('START');
    });
  });

  describe('recording a session that is still running', () => {
    const T0 = new Date('2026-12-18T10:00:00Z').getTime();

    function renderDeepFocus() {
      return render(
        <MemoryRouter initialEntries={['/deep-focus']}>
          <AuthProvider><FocusProvider>
            <DeepFocus />
          </FocusProvider></AuthProvider>
        </MemoryRouter>
      );
    }

    async function startAndWait(ms) {
      await act(async () => {});
      await act(async () => {
        document.getElementById('deep-primary-btn').click();
      });
      vi.setSystemTime(T0 + ms);
    }

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(T0);
      vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('records exactly one session when the page is left during a running session', async () => {
      const { unmount } = renderDeepFocus();
      await startAndWait(60000);

      unmount();

      expect(addDoc).toHaveBeenCalledTimes(1);
      expect(addDoc.mock.calls[0][1]).toMatchObject({ deep: true, duration: 1, userId: 'test-user-123' });
    });

    it('writes exactly one session when the exit link navigates to /focus during a running session', async () => {
      render(
        <MemoryRouter initialEntries={['/deep-focus']}>
          <AuthProvider><FocusProvider>
            <Routes>
              <Route path="/deep-focus" element={<DeepFocus />} />
              <Route path="/focus" element={<div data-testid="focus-page">Focus</div>} />
            </Routes>
          </FocusProvider></AuthProvider>
        </MemoryRouter>
      );
      await startAndWait(60000);

      await act(async () => {
        screen.getByRole('link', { name: 'Exit deep focus' }).click();
      });

      expect(screen.getByTestId('focus-page')).toBeInTheDocument();
      expect(addDoc).toHaveBeenCalledTimes(1);
    });

    it('records a paused session on unmount too', async () => {
      const { unmount } = renderDeepFocus();
      await startAndWait(120000);
      await act(async () => {
        document.getElementById('deep-primary-btn').click();
      });
      vi.setSystemTime(T0 + 600000);

      unmount();

      expect(addDoc).toHaveBeenCalledTimes(1);
      expect(addDoc.mock.calls[0][1]).toMatchObject({ duration: 2 });
    });

    it('does not record a session shorter than 5 seconds on unmount', async () => {
      const { unmount } = renderDeepFocus();
      await startAndWait(3000);

      unmount();

      expect(addDoc).not.toHaveBeenCalled();
    });

    it('does not record again on unmount after the session was stopped', async () => {
      const { unmount } = renderDeepFocus();
      await startAndWait(60000);
      await act(async () => {
        document.getElementById('deep-secondary-btn').click();
      });
      expect(addDoc).toHaveBeenCalledTimes(1);

      unmount();

      expect(addDoc).toHaveBeenCalledTimes(1);
    });

    it('asks for confirmation before the tab closes only while the timer runs', async () => {
      renderDeepFocus();
      await act(async () => {});

      const idleEvent = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(idleEvent);
      expect(idleEvent.defaultPrevented).toBe(false);

      await act(async () => {
        document.getElementById('deep-primary-btn').click();
      });
      const runningEvent = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(runningEvent);
      expect(runningEvent.defaultPrevented).toBe(true);

      await act(async () => {
        document.getElementById('deep-primary-btn').click();
      });
      const pausedEvent = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(pausedEvent);
      expect(pausedEvent.defaultPrevented).toBe(false);
    });

    it('shows a retry banner when saving fails and saves the same session on retry', async () => {
      addDoc.mockRejectedValueOnce(new Error('write failed'));
      renderDeepFocus();
      await startAndWait(60000);

      await act(async () => {
        document.getElementById('deep-secondary-btn').click();
      });

      expect(screen.getByRole('alert')).toHaveTextContent('Your last focus session could not be saved.');
      expect(addDoc).toHaveBeenCalledTimes(1);
      const firstEnd = addDoc.mock.calls[0][1].endTime;

      vi.setSystemTime(T0 + 90000);
      await act(async () => {
        screen.getByRole('button', { name: 'Retry' }).click();
      });

      expect(addDoc).toHaveBeenCalledTimes(2);
      expect(addDoc.mock.calls[1][1].endTime).toBe(firstEnd);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('shows the subject the session counts toward, and keeps it on a retry', async () => {
      const withSubjects = (subjects) => ({ exists: () => true, data: () => ({ agreed_to_terms: true, focusData: { subjects } }) });
      let emit;
      getDoc.mockResolvedValueOnce(withSubjects([])).mockResolvedValueOnce(withSubjects(['Art', 'Maths']));
      onSnapshot.mockImplementationOnce((ref, next) => { emit = next; return vi.fn(); });
      addDoc.mockRejectedValueOnce(new Error('write failed'));
      renderDeepFocus();
      await startAndWait(60000);
      expect(screen.getByText('Counting toward Art')).toBeInTheDocument();
      await act(async () => { document.getElementById('deep-secondary-btn').click(); });

      // The subject is deleted elsewhere before the retry
      await act(async () => { emit(withSubjects(['Maths'])); });
      expect(screen.getByText('Counting toward Maths')).toBeInTheDocument();
      await act(async () => { screen.getByRole('button', { name: 'Retry' }).click(); });

      expect(addDoc.mock.calls.map(([, session]) => session.subject)).toEqual(['Art', 'Art']);
    });

    it('keeps the banner when the retry fails too', async () => {
      addDoc.mockRejectedValueOnce(new Error('write failed')).mockRejectedValueOnce(new Error('still failing'));
      renderDeepFocus();
      await startAndWait(60000);
      await act(async () => {
        document.getElementById('deep-secondary-btn').click();
      });

      await act(async () => {
        screen.getByRole('button', { name: 'Retry' }).click();
      });

      expect(addDoc).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
  });
});
