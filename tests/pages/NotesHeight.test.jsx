import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Notes from '../../src/pages/Notes';
import { NoteProvider } from '../../src/context/NoteContext';
import { AuthProvider } from '../../src/context/AuthContext';

// jsdom does no layout, so the height of the content is supplied here
let contentHeight;

describe('Notes page note height', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    contentHeight = 900;
    Object.defineProperty(HTMLTextAreaElement.prototype, 'scrollHeight', {
      configurable: true,
      get: () => contentHeight,
    });
  });

  afterEach(() => {
    delete HTMLTextAreaElement.prototype.scrollHeight;
  });

  const openWithOneNote = async () => {
    render(
      <AuthProvider>
        <NoteProvider>
          <Notes />
        </NoteProvider>
      </AuthProvider>,
      { wrapper: MemoryRouter }
    );
    await act(async () => {});
    await act(async () => {
      screen.getByRole('button', { name: /New Note/i }).click();
    });
    return screen.getByPlaceholderText('Write your note here');
  };

  it('makes a long note as tall as its content', async () => {
    const textarea = await openWithOneNote();

    expect(textarea.style.height).toBe('900px');
    expect(textarea.parentElement.style.minHeight).toBe('');
  });

  it('fits the note again when the window changes size', async () => {
    const textarea = await openWithOneNote();
    contentHeight = 1400;

    await act(async () => {
      window.dispatchEvent(new Event('resize'));
    });

    expect(textarea.style.height).toBe('1400px');
  });
});
