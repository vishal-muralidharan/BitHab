import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminApp from '../../src/admin/AdminApp';
import { isAdminPath } from '../../src/admin/isAdminPath';
import { DEFAULT_FEATURE_FLAGS, FEATURE_FLAGS } from '../../src/utils/featureFlags';

function setup(session, saved = {}, flags = FEATURE_FLAGS) {
  const listeners = {};
  const client = {
    onSession: (next) => {
      listeners.session = next;
      next(session);
      return vi.fn();
    },
    onFlags: (next, onError) => {
      listeners.flags = next;
      listeners.error = onError;
      next({ ...DEFAULT_FEATURE_FLAGS, ...saved });
      return vi.fn();
    },
    signIn: vi.fn().mockResolvedValue(),
    signOut: vi.fn(),
    saveFlags: vi.fn().mockResolvedValue(),
  };
  render(<AdminApp client={client} flags={flags} name="BitHab" />);
  return { client, listeners, user: userEvent.setup() };
}
const ADMIN = { status: 'admin', email: 'admin@example.com' };
const toggle = (label) => screen.getByRole('switch', { name: label });

beforeEach(() => window.history.replaceState(null, '', '/admin'));

describe('admin sign in', () => {
  it('shows the login page at /admin/login when nobody is signed in', async () => {
    const { client, user } = setup({ status: 'signedOut' });
    expect(window.location.pathname).toBe('/admin/login');
    await user.type(screen.getByLabelText('Email'), 'admin@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret-1');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(client.signIn).toHaveBeenCalledWith('admin@example.com', 'secret-1');
  });

  it('says the same for a wrong email and a wrong password', async () => {
    const { client, user } = setup({ status: 'signedOut' });
    client.signIn.mockRejectedValue({ code: 'auth/user-not-found' });
    await user.type(screen.getByLabelText('Email'), 'x@example.com');
    await user.type(screen.getByLabelText('Password'), 'nope');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password.');
  });

  it('shows no flags to an account that is not an admin', async () => {
    const { client, user } = setup({ status: 'denied', email: 'user@example.com' });
    expect(screen.getByRole('heading', { name: 'No access' })).toBeInTheDocument();
    expect(screen.queryByRole('switch')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(client.signOut).toHaveBeenCalled();
  });

  it('goes to /admin after the sign in', () => {
    const { listeners } = setup({ status: 'signedOut' });
    act(() => listeners.session(ADMIN));
    expect(window.location.pathname).toBe('/admin');
  });

  it('takes only the admin paths', () => {
    expect(['/admin', '/admin/', '/admin/login'].every(isAdminPath)).toBe(true);
    expect(['/', '/administrator', '/app/admin', '/login'].some(isAdminPath)).toBe(false);
  });
});

describe('flags page', () => {
  it('lists every flag of the registry with its state', () => {
    setup(ADMIN, { focus: false });
    expect(screen.getAllByRole('switch')).toHaveLength(FEATURE_FLAGS.length);
    expect(toggle('Focus')).toHaveAttribute('aria-checked', 'false');
    expect(toggle('Goals')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('1 changed from the default')).toBeInTheDocument();
  });

  it('shows a flag that is new in the registry without any other change', () => {
    const client = {
      onSession: (next) => {
        next(ADMIN);
        return vi.fn();
      },
      onFlags: (next) => {
        next({ fresh: true });
        return vi.fn();
      },
    };
    render(<AdminApp client={client} name="BitHab" flags={[{ key: 'fresh', label: 'Fresh', group: 'New', description: 'd', default: true }]} />);
    expect(screen.getByRole('region', { name: 'New' })).toBeInTheDocument();
    expect(toggle('Fresh')).toHaveAttribute('aria-checked', 'true');
  });

  it('saves only the flag that was changed and says so', async () => {
    const { client, user } = setup(ADMIN);
    await user.click(toggle('Lists'));
    expect(client.saveFlags).toHaveBeenCalledWith({ lists: false });
    expect(await screen.findByText('Lists is now off.')).toBeInTheDocument();
  });

  it('shows a save that failed and keeps the real state', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { client, user } = setup(ADMIN);
    client.saveFlags.mockRejectedValue(new Error('permission-denied'));
    await user.click(toggle('Lists'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved.');
    expect(toggle('Lists')).toHaveAttribute('aria-checked', 'true');
    console.error.mockRestore();
  });

  it('asks before it changes a flag that has a question', async () => {
    const { client, user } = setup(ADMIN, {}, [{ ...FEATURE_FLAGS[0], confirm: 'Are you sure?' }]);
    await user.click(toggle('Goals'));
    expect(screen.getByRole('group', { name: 'Confirm this change' })).toHaveTextContent('Are you sure?');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(client.saveFlags).not.toHaveBeenCalled();
    await user.click(toggle('Goals'));
    await user.click(screen.getByRole('button', { name: 'Change it' }));
    expect(client.saveFlags).toHaveBeenCalledWith({ goals: false });
  });

  it('resets only the changed flags, after a question', async () => {
    const { client, user } = setup(ADMIN, { focus: false, notes: false });
    await user.click(screen.getByRole('button', { name: 'Reset all' }));
    const question = screen.getByRole('group', { name: 'Confirm this change' });
    expect(question).toHaveTextContent('Notes, Focus');
    await user.click(within(question).getByRole('button', { name: 'Change it' }));
    expect(client.saveFlags).toHaveBeenCalledWith({ notes: true, focus: true });
  });

  it('finds a flag by its name, key or description', async () => {
    const { user } = setup(ADMIN);
    await user.type(screen.getByRole('searchbox'), 'year view');
    expect(screen.getAllByRole('switch')).toEqual([toggle('Streaks and history')]);
    await user.type(screen.getByRole('searchbox'), ' nothing');
    expect(screen.getByText('No flag matches this search.')).toBeInTheDocument();
  });

  it('says it when the flags cannot be loaded', async () => {
    const client = {
      onSession: (next) => {
        next(ADMIN);
        return vi.fn();
      },
      onFlags: (_, onError) => {
        setTimeout(onError);
        return vi.fn();
      },
    };
    render(<AdminApp client={client} flags={FEATURE_FLAGS} name="BitHab" />);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not load the flags.'));
  });
});
