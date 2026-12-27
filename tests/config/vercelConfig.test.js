import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

const config = JSON.parse(readFileSync('vercel.json', 'utf8'));
const headers = Object.fromEntries(config.headers[0].headers.map(({ key, value }) => [key, value]));
const policy = Object.fromEntries(headers['Content-Security-Policy'].split('; ').map(rule => {
  const [name, ...sources] = rule.split(' ');
  return [name, sources];
}));

describe('vercel.json', () => {
  it('sends the headers with every page', () => {
    expect(config.headers[0].source).toBe('/(.*)');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
  });

  it('opens the app for every address but those of the functions', () => {
    const [{ source, destination }] = config.rewrites;
    const matches = (path) => new RegExp(`^${source}$`).test(path);
    expect(destination).toBe('/index.html');
    expect(['/', '/login', '/settings', '/admin/login', '/reset-password'].every(matches)).toBe(true);
    expect(matches('/api/delete-account')).toBe(false);
  });

  it('stops other sites from framing the app', () => {
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(policy['frame-ancestors']).toEqual(["'none'"]);
  });

  it('allows no inline or evaluated script, and no script from another host', () => {
    expect(policy['default-src']).toEqual(["'self'"]);
    expect(policy['script-src']).toEqual(["'self'"]);
    expect(policy['object-src']).toEqual(["'none'"]);
    expect(policy['base-uri']).toEqual(["'self'"]);
    expect(headers['Content-Security-Policy']).not.toMatch(/unsafe|\*( |;|$)|http:/);
  });

  it('allows what sign-in, data, live updates and error reports need', () => {
    expect(policy['connect-src']).toEqual(["'self'", 'https://*.supabase.co', 'wss://*.supabase.co', 'https://*.sentry.io']);
  });

  it('does not get in the way of fullscreen', () => {
    expect(headers['Permissions-Policy']).not.toMatch(/fullscreen/);
  });
});
