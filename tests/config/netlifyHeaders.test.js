import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

const toml = readFileSync('netlify.toml', 'utf8');
const block = toml.split('[[headers]]')[1];
const headers = Object.fromEntries([...block.matchAll(/^\s+([A-Za-z-]+) = "([^"]*)"$/gm)].map(([, name, value]) => [name, value]));
const policy = Object.fromEntries(headers['Content-Security-Policy'].split('; ').map(rule => {
  const [name, ...sources] = rule.split(' ');
  return [name, sources];
}));

describe('the headers in netlify.toml', () => {
  it('apply to every page', () => {
    expect(block).toMatch(/for = "\/\*"/);
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
  });

  it('stop other sites from framing the app', () => {
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(policy['frame-ancestors']).toEqual(["'none'"]);
  });

  it('allow no inline or evaluated script, and no script from an unknown host', () => {
    expect(policy['default-src']).toEqual(["'self'"]);
    expect(policy['script-src']).toEqual(["'self'", 'https://apis.google.com']);
    expect(policy['object-src']).toEqual(["'none'"]);
    expect(policy['base-uri']).toEqual(["'self'"]);
    expect(headers['Content-Security-Policy']).not.toMatch(/unsafe|\*( |;|$)|http:/);
  });

  it('allow what sign-in, data and error reports need', () => {
    expect(policy['connect-src']).toEqual(expect.arrayContaining(["'self'", 'https://*.googleapis.com', 'https://*.sentry.io']));
    expect(policy['frame-src']).toEqual(['https://*.firebaseapp.com']);
  });

  it('do not get in the way of the Google window or of fullscreen', () => {
    expect(headers).not.toHaveProperty('Cross-Origin-Opener-Policy');
    expect(headers['Permissions-Policy']).not.toMatch(/fullscreen/);
  });
});
