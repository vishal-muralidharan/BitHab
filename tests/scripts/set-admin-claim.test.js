import { describe, expect, it, vi } from 'vitest';
import { run } from '../../scripts/set-admin-claim';

function setup() {
  const auth = { getUser: vi.fn(async () => ({ customClaims: { plan: 'pro' } })), setCustomUserClaims: vi.fn() };
  const lines = [];
  return { auth, lines, deps: { openAuth: vi.fn(() => auth), write: (line) => lines.push(line) } };
}

describe('set-admin-claim', () => {
  it('needs a user id', async () => {
    const { deps, lines } = setup();
    expect(await run(['--dry-run'], deps)).toBe(1);
    expect(lines[0]).toMatch(/^Usage/);
  });

  it('only says what it would do in a dry run', async () => {
    const { deps } = setup();
    expect(await run(['u1', '--dry-run'], deps)).toBe(0);
    expect(deps.openAuth).not.toHaveBeenCalled();
  });

  it('keeps the other claims of the user', async () => {
    const { deps, auth } = setup();
    expect(await run(['u1'], deps)).toBe(0);
    expect(auth.setCustomUserClaims).toHaveBeenCalledWith('u1', { plan: 'pro', admin: true });
  });

  it('never prints a part of a credential that is not JSON', async () => {
    const { deps, lines } = setup();
    deps.openAuth.mockImplementation(() => JSON.parse('secret-value'));
    expect(await run(['u1'], deps)).toBe(1);
    expect(lines.join()).not.toContain('secret');
  });
});
