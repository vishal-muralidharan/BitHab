import { connectAuthEmulator } from 'firebase/auth';
import { connectFirestoreEmulator } from 'firebase/firestore';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { connectLocalEmulators, localConfig } from '../../src/utils/emulators';

vi.mock('firebase/auth', () => ({ connectAuthEmulator: vi.fn() }));
vi.mock('firebase/firestore', () => ({ connectFirestoreEmulator: vi.fn() }));

const CONFIG = { projectId: 'real', apiKey: 'k' };

describe('local emulators', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    { DEV: true },
    { DEV: true, VITE_USE_EMULATORS: 'false' },
    { DEV: false, VITE_USE_EMULATORS: 'true' }
  ])('is never used with %o', (env) => {
    connectLocalEmulators(env, 'auth', 'db');
    expect(connectAuthEmulator).not.toHaveBeenCalled();
    expect(connectFirestoreEmulator).not.toHaveBeenCalled();
    expect(localConfig(env, CONFIG)).toBe(CONFIG);
  });

  it('takes the whole app away from the real project', () => {
    const env = { DEV: true, VITE_USE_EMULATORS: 'true', VITE_AUTH_EMULATOR_PORT: '9399' };
    connectLocalEmulators(env, 'auth', 'db');
    expect(connectAuthEmulator).toHaveBeenCalledWith('auth', 'http://127.0.0.1:9399', { disableWarnings: true });
    expect(connectFirestoreEmulator).toHaveBeenCalledWith('db', '127.0.0.1', 8385);
    expect(localConfig(env, CONFIG)).toEqual({ projectId: 'demo-bithab', apiKey: 'k' });
  });
});
