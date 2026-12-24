import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { useDailyNoteDraft } from '../../src/hooks/useDailyNoteDraft';

const monday = { id: 'n1', type: 'daily', date: '2026-12-21', content: 'Monday' };

function open(overrides = {}) {
  const addNote = vi.fn(async () => {});
  const updateNote = vi.fn(async () => {});
  const run = vi.fn((action) => action());
  const initialProps = { date: '2026-12-21', notes: [monday], addNote, updateNote, run, ...overrides };
  const hook = renderHook((props) => useDailyNoteDraft(props), { initialProps });
  const type = (text) => act(() => {
    hook.result.current.onFocus();
    hook.result.current.onChange(text);
  });
  return { ...hook, addNote, updateNote, run, initialProps, type };
}

describe('useDailyNoteDraft', () => {
  it('saves a change when the box loses focus', async () => {
    const { result, type, updateNote, addNote, run } = open();
    type('Monday, edited');

    await act(() => result.current.onBlur());

    expect(updateNote).toHaveBeenCalledTimes(1);
    expect(updateNote).toHaveBeenCalledWith('n1', { content: 'Monday, edited' });
    expect(addNote).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('adds a note for a day that has none', async () => {
    const { result, type, addNote } = open({ notes: [] });
    type('  First line  ');

    await act(() => result.current.onBlur());

    expect(addNote).toHaveBeenCalledWith('2026-12-21', 'First line', 'daily');
  });

  it('saves nothing when the text did not change', async () => {
    const { result, updateNote, addNote } = open();
    act(() => result.current.onFocus());

    await act(() => result.current.onBlur());

    expect(updateNote).not.toHaveBeenCalled();
    expect(addNote).not.toHaveBeenCalled();
  });

  it('saves to the day being left when the day changes', () => {
    const { result, rerender, type, addNote, updateNote, initialProps } = open({ notes: [] });
    type('Written on Monday');

    act(() => result.current.saveNow());
    rerender({ ...initialProps, date: '2026-12-22' });

    expect(addNote).toHaveBeenCalledTimes(1);
    expect(addNote).toHaveBeenCalledWith('2026-12-21', 'Written on Monday', 'daily');
    expect(updateNote).not.toHaveBeenCalled();
    expect(result.current.draft).toBe('');
  });

  it('saves the typed text once when the page is left', () => {
    const { unmount, type, updateNote } = open();
    type('Half written');

    unmount();

    expect(updateNote).toHaveBeenCalledTimes(1);
    expect(updateNote).toHaveBeenCalledWith('n1', { content: 'Half written' });
  });

  it('does not save while editing when the note functions change, and uses the new ones on leaving', () => {
    const { rerender, unmount, type, updateNote, initialProps } = open();
    type('Still typing');
    const later = vi.fn(async () => {});

    rerender({ ...initialProps, updateNote: later });
    expect(updateNote).not.toHaveBeenCalled();
    expect(later).not.toHaveBeenCalled();

    unmount();
    expect(later).toHaveBeenCalledWith('n1', { content: 'Still typing' });
  });
});
