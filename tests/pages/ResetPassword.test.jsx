import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../src/api/auth';
import ResetPassword from '../../src/pages/ResetPassword';

function open({ cameWithLink = true } = {}) {
  vi.spyOn(authApi, 'onPasswordRecovery').mockImplementation((_auth, listener) => {
    if (cameWithLink) listener();
    return () => {};
  });
  render(
    <MemoryRouter initialEntries={['/reset-password']}>
      <Routes>
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/" element={<p>Dashboard</p>} />
      </Routes>
    </MemoryRouter>
  );
}
async function save(password, confirm = password) {
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: confirm } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save password' })); });
}

describe('the page of the reset email', () => {
  afterEach(() => {
    authApi.updatePassword.mockReset().mockResolvedValue();
    vi.restoreAllMocks();
  });

  it('stores the new password and opens the app', async () => {
    open();
    await save('new-secret');
    expect(authApi.updatePassword).toHaveBeenCalledWith(expect.anything(), 'new-secret');
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
  });

  it('does not send an empty password or 2 different ones', async () => {
    open();
    await save('');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a new password.');
    await save('new-secret', 'new-secreT');
    expect(screen.getByRole('alert')).toHaveTextContent('Passwords do not match');
    expect(authApi.updatePassword).not.toHaveBeenCalled();
  });

  it('explains a refused password and stays open', async () => {
    authApi.updatePassword.mockRejectedValue({ code: 'auth/weak-password' });
    open();
    await save('abc');
    expect(screen.getByRole('alert')).toHaveTextContent('That password is too weak.');
    expect(screen.getByRole('button', { name: 'Save password' })).toBeEnabled();
  });

  it('changes nothing without a valid link', () => {
    open({ cameWithLink: false });
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
    expect(screen.getByText(/This link has expired or was used already/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the login page' })).toHaveAttribute('href', '/login');
  });
});
