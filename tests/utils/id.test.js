import { describe, it, expect, vi, afterEach } from 'vitest';
import { createId } from '../../src/utils/id';

describe('createId', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps the prefix in front', () => {
    expect(createId('goal_')).toMatch(/^goal_.+/);
    expect(createId('activity-')).toMatch(/^activity-.+/);
  });

  it('gives 10000 different ids, even within the same millisecond', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
    const ids = new Set(Array.from({ length: 10000 }, () => createId('sub_')));
    expect(ids.size).toBe(10000);
  });

  it('still gives different ids where crypto.randomUUID does not exist', () => {
    vi.stubGlobal('crypto', {});
    vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
    const ids = new Set(Array.from({ length: 10000 }, () => createId('note_')));
    expect(ids.size).toBe(10000);
    expect([...ids][0]).toMatch(/^note_[a-z0-9]+-[a-z0-9]+$/);
  });
});
