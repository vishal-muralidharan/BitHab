import { describe, expect, it, vi } from 'vitest';
import { run } from '../../scripts/set-admin-claim';

function setup(error = null) {
  const updateUserById = vi.fn(async () => ({ error }));
  const lines = [];
  return { updateUserById, lines, deps: { open: vi.fn(() => ({ auth: { admin: { updateUserById } } })), write: (line) => lines.push(line) } };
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
    expect(deps.open).not.toHaveBeenCalled();
  });

  it('writes to the part of the account that its owner cannot change', async () => {
    const { deps, updateUserById } = setup();
    expect(await run(['u1'], deps)).toBe(0);
    expect(updateUserById).toHaveBeenCalledWith('u1', { app_metadata: { admin: true } });
  });

  it('says so when it fails', async () => {
    const { deps, lines } = setup(new Error('User not found'));
    expect(await run(['u1'], deps)).toBe(1);
    expect(lines.join()).toContain('User not found');
  });
});
