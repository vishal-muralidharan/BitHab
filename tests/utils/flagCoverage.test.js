// Every listed flag is checked somewhere, and every checked flag is listed. Without this a switch on the admin page
// could do nothing, or a typing mistake in a key would leave a feature on for ever.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FEATURE_FLAGS } from '../../src/utils/featureFlags';

const sources = ['src'].flatMap((folder) =>
  readdirSync(folder, { recursive: true })
    .filter((file) => /\.jsx?$/.test(file) && !file.endsWith('featureFlags.js'))
    .map((file) => readFileSync(join(folder, file), 'utf8')),
);
const CHECKS = [/isEnabled\('(\w+)'\)/g, /<Feature(?:Page)? flag="(\w+)"/g];
const checked = new Set(sources.flatMap((text) => CHECKS.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => match[1]))));

describe('feature flag coverage', () => {
  it.each(FEATURE_FLAGS.map((flag) => flag.key))('"%s" is checked in the code', (key) => {
    expect([...checked]).toContain(key);
  });

  it('every key checked in the code is listed', () => {
    const listed = FEATURE_FLAGS.map((flag) => flag.key);
    expect([...checked].filter((key) => !listed.includes(key))).toEqual([]);
  });

  it('every flag has the texts the admin page shows, and no key is used twice', () => {
    for (const flag of FEATURE_FLAGS) {
      expect(flag.label && flag.group && flag.description).toBeTruthy();
      expect(typeof flag.default).toBe('boolean');
    }
    expect(new Set(FEATURE_FLAGS.map((flag) => flag.key)).size).toBe(FEATURE_FLAGS.length);
  });
});
