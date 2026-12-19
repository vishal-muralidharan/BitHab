import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { useSerializedDocField } from '../../src/hooks/useSerializedDocField';

// A promise that the test settles by hand, to control when a write finishes
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const sortedUnique = (raw) => (Array.isArray(raw) ? [...new Set(raw)].sort() : []);

describe('useSerializedDocField', () => {
  it('applies a change to the state at once and persists the sanitized value', async () => {
    const persist = vi.fn(() => Promise.resolve());
    const { result } = renderHook(() =>
      useSerializedDocField({ initialValue: [], sanitize: sortedUnique, persist })
    );

    await act(async () => {
      await result.current.mutate(() => ['b', 'a', 'a']);
    });

    expect(result.current.value).toEqual(['a', 'b']);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(persist).toHaveBeenCalledWith(['a', 'b']);
  });

  it('runs writes one after another in call order, each from the latest value', async () => {
    const first = deferred();
    const order = [];
    const persist = vi.fn((next) => {
      order.push(`start:${next.join('')}`);
      if (next.join('') === 'a') return first.promise.then(() => order.push('end:a'));
      return Promise.resolve().then(() => order.push(`end:${next.join('')}`));
    });
    const { result } = renderHook(() => useSerializedDocField({ initialValue: [], persist }));

    let p1;
    let p2;
    act(() => {
      p1 = result.current.mutate(prev => [...prev, 'a']);
      p2 = result.current.mutate(prev => [...prev, 'b']);
    });

    // The second change is built on the first one, but its write waits for the first write to finish
    expect(result.current.value).toEqual(['a', 'b']);
    await act(async () => {});
    expect(order).toEqual(['start:a']);

    await act(async () => {
      first.resolve();
      await Promise.all([p1, p2]);
    });

    expect(order).toEqual(['start:a', 'end:a', 'start:ab', 'end:ab']);
    expect(result.current.value).toEqual(['a', 'b']);
  });

  it('rolls back to the previous value and rejects when the latest write fails', async () => {
    const persist = vi.fn(() => Promise.reject(new Error('write failed')));
    const { result } = renderHook(() => useSerializedDocField({ initialValue: ['x'], persist }));

    let caught;
    await act(async () => {
      try {
        await result.current.mutate(() => ['y']);
      } catch (err) {
        caught = err;
      }
    });

    expect(caught?.message).toBe('write failed');
    expect(result.current.value).toEqual(['x']);
    expect(result.current.getValue()).toEqual(['x']);
  });

  it('does not roll back over a newer change when an older write fails', async () => {
    const first = deferred();
    const persist = vi.fn((next) => (next.join('') === 'a' ? first.promise : Promise.resolve()));
    const { result } = renderHook(() => useSerializedDocField({ initialValue: [], persist }));

    let p1;
    let p2;
    act(() => {
      p1 = result.current.mutate(prev => [...prev, 'a']);
      p2 = result.current.mutate(prev => [...prev, 'b']);
    });
    const settled = Promise.allSettled([p1, p2]);

    await act(async () => {
      first.reject(new Error('first failed'));
      await settled;
    });

    // The first write failed, but a newer change exists, so the state is not rolled back to []
    expect(result.current.value).toEqual(['a', 'b']);
    expect((await settled)[0].status).toBe('rejected');
  });

  it('reports pending while a write is in flight and ignores remote values until it ends', async () => {
    const write = deferred();
    const persist = vi.fn(() => write.promise);
    const { result } = renderHook(() => useSerializedDocField({ initialValue: ['x'], persist }));

    let p;
    act(() => {
      p = result.current.mutate(() => ['local']);
    });
    expect(result.current.pending).toBe(true);
    expect(result.current.hasPendingWrites()).toBe(true);

    let applied;
    act(() => {
      applied = result.current.applyRemote(['from-server']);
    });
    expect(applied).toBe(false);
    expect(result.current.value).toEqual(['local']);

    await act(async () => {
      write.resolve();
      await p;
    });
    expect(result.current.pending).toBe(false);

    act(() => {
      applied = result.current.applyRemote(['from-server']);
    });
    expect(applied).toBe(true);
    expect(result.current.value).toEqual(['from-server']);
  });

  it('sanitizes remote values and keeps the same state object when nothing changed', () => {
    const { result } = renderHook(() =>
      useSerializedDocField({ initialValue: [], sanitize: sortedUnique })
    );

    act(() => {
      result.current.applyRemote(['b', 'a', 'b']);
    });
    const before = result.current.value;
    expect(before).toEqual(['a', 'b']);

    act(() => {
      result.current.applyRemote(['a', 'b']);
    });
    expect(result.current.value).toBe(before);
  });

  it('keeps changes local and resolves when there is nothing to persist to', async () => {
    const { result } = renderHook(() => useSerializedDocField({ initialValue: [], persist: null }));

    await act(async () => {
      await result.current.mutate(() => ['local']);
    });

    expect(result.current.value).toEqual(['local']);
    expect(result.current.pending).toBe(false);
  });

  it('reset goes back to the initial value', async () => {
    const { result } = renderHook(() => useSerializedDocField({ initialValue: ['start'], persist: null }));

    await act(async () => {
      await result.current.mutate(() => ['changed']);
    });
    act(() => {
      result.current.reset();
    });

    expect(result.current.value).toEqual(['start']);
    expect(result.current.getValue()).toEqual(['start']);
  });

  it('uses the latest persist function without a new mutate', async () => {
    const first = vi.fn(() => Promise.resolve());
    const second = vi.fn(() => Promise.resolve());
    const { result, rerender } = renderHook(
      ({ persist }) => useSerializedDocField({ initialValue: [], persist }),
      { initialProps: { persist: first } }
    );
    const mutateBefore = result.current.mutate;

    rerender({ persist: second });
    await act(async () => {
      await result.current.mutate(() => ['a']);
    });

    expect(result.current.mutate).toBe(mutateBefore);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
