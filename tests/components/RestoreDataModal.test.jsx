import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import RestoreDataModal from '../../src/components/settings/RestoreDataModal';
import * as api from '../../src/api/user';
import { RestoreError } from '../../src/utils/restore';

vi.mock('../../src/api/user', () => ({ previewRestore: vi.fn(), restoreUserData: vi.fn() }));

const EXPORT = { user_id: 'u', exported_at: 'now', profile: {} };
const PLAN = { total: 3, unreadable: 0, isOtherAccount: false, rows: [{ label: 'Goals', added: 3, present: 2 }] };
const onClose = vi.fn();
const choose = (text = JSON.stringify(EXPORT)) => {
  const file = new File([text], 'mine.json', { type: 'application/json' });
  file.text = async () => text;
  fireEvent.change(screen.getByLabelText('Export file (.json)'), { target: { files: [file] } });
};

describe('RestoreDataModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    api.previewRestore.mockResolvedValue(PLAN);
    render(<RestoreDataModal onClose={onClose} />);
  });

  it('shows what would be added, and writes only after the confirmation', async () => {
    api.restoreUserData.mockResolvedValue(3);
    expect(screen.queryByRole('button', { name: /^Restore/ })).not.toBeInTheDocument();
    choose();

    expect(await screen.findByRole('row', { name: 'Goals 3 2' })).toBeInTheDocument();
    expect(api.previewRestore).toHaveBeenCalledWith(EXPORT);
    expect(api.restoreUserData).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Restore 3 items' }));
    expect(await screen.findByText('Done. 3 items restored.')).toBeInTheDocument();
    expect(api.restoreUserData).toHaveBeenCalledWith(EXPORT);
    expect(screen.queryByLabelText('Export file (.json)')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('offers no restore when nothing is missing', async () => {
    api.previewRestore.mockResolvedValue({ ...PLAN, total: 0, rows: [{ label: 'Goals', added: 0, present: 2 }] });
    choose();
    expect(await screen.findByText(/would add nothing\. Items that are here already are not compared/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Restore/ })).not.toBeInTheDocument();
  });

  it('says when the file is from another account or has unreadable items', async () => {
    api.previewRestore.mockResolvedValue({ ...PLAN, isOtherAccount: true, unreadable: 1 });
    choose();
    expect(await screen.findByText('This file comes from another account.')).toBeInTheDocument();
    expect(screen.getByText('1 item in the file cannot be read and will be left out.')).toBeInTheDocument();
  });

  it('shows the reason for a wrong file, and takes another one', async () => {
    choose('not json');
    expect(await screen.findByRole('alert')).toHaveTextContent('not a BitHab export, or it is damaged');
    expect(api.previewRestore).not.toHaveBeenCalled();

    choose();
    expect(await screen.findByRole('button', { name: 'Restore 3 items' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows why a file does not fit', async () => {
    api.previewRestore.mockRejectedValue(new RestoreError('There is not enough room'));
    choose();
    expect(await screen.findByRole('alert')).toHaveTextContent('There is not enough room');
  });

  it('can be tried again after a failure, and cannot be closed while it writes', async () => {
    let fail;
    api.restoreUserData.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; })).mockResolvedValueOnce(1);
    choose();
    fireEvent.click(await screen.findByRole('button', { name: 'Restore 3 items' }));
    expect(screen.getByRole('button', { name: 'Restoring...' })).toBeDisabled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    fail(new Error('offline'));
    expect(await screen.findByRole('alert')).toHaveTextContent('did not finish. Try again');
    fireEvent.click(screen.getByRole('button', { name: 'Restore 3 items' }));
    expect(await screen.findByText('Done. 1 item restored.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
});
