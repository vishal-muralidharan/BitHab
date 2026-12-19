import { describe, it, expect } from 'vitest';
import {
  estimateBytes,
  assertWithinLimit,
  userMessageFor,
  StorageLimitError,
  MAX_WRITE_BYTES
} from '../../src/utils/docSize';

describe('docSize', () => {
  it('estimates the JSON size in bytes, counting multi-byte characters', () => {
    expect(estimateBytes({})).toBe(2);
    expect(estimateBytes({ a: 'xyz' })).toBe(JSON.stringify({ a: 'xyz' }).length);
    // "é" is 2 bytes in UTF-8
    expect(estimateBytes('é')).toBe(4);
  });

  it('lets a payload below the limit through', () => {
    expect(() => assertWithinLimit({ notes: 'x'.repeat(899000) })).not.toThrow();
  });

  it('throws a StorageLimitError for a 950000-byte payload', () => {
    let caught;
    try {
      assertWithinLimit({ notes: 'x'.repeat(950000) });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(StorageLimitError);
    expect(caught.code).toBe('storage-limit');
    expect(caught.message).toContain('almost at the storage limit');
    expect(MAX_WRITE_BYTES).toBe(900000);
  });

  it('userMessageFor shows the storage message only for a storage-limit error', () => {
    expect(userMessageFor(new StorageLimitError(), 'Fallback')).toContain('almost at the storage limit');
    expect(userMessageFor(new Error('boom'), 'Fallback')).toBe('Fallback');
    expect(userMessageFor(undefined, 'Fallback')).toBe('Fallback');
  });
});
