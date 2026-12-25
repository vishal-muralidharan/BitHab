import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Modal from '../../src/components/common/Modal';

function Harness({ onClose = vi.fn(), withInput = false }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button onClick={() => setOpen(true)}>Open dialog</button>
      <button>Behind the dialog</button>
      {open && (
        <Modal title="Edit item" onClose={() => { onClose(); setOpen(false); }}>
          <div>
            {withInput && <input aria-label="Name" autoFocus />}
            <button>First action</button>
            <button>Last action</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function openDialog(props) {
  render(<Harness {...props} />);
  const opener = screen.getByRole('button', { name: 'Open dialog' });
  opener.focus();
  fireEvent.click(opener);
  return opener;
}

describe('Modal', () => {
  it('is a labelled modal dialog', () => {
    openDialog();
    const dialog = screen.getByRole('dialog', { name: 'Edit item' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
  });

  it('moves focus to the first control when it opens', () => {
    openDialog();
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus();
  });

  it('leaves focus on a child that took it, such as an autoFocus input', () => {
    openDialog({ withInput: true });
    expect(screen.getByLabelText('Name')).toHaveFocus();
  });

  it('keeps Tab inside: from the last control it goes to the first', () => {
    openDialog();
    screen.getByRole('button', { name: 'Last action' }).focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus();
  });

  it('keeps Shift+Tab inside: from the first control it goes to the last', () => {
    openDialog();
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(screen.getByRole('button', { name: 'Last action' })).toHaveFocus();
  });

  it('pulls focus back in when it is outside the dialog and Tab is pressed', () => {
    openDialog();
    screen.getByRole('button', { name: 'Behind the dialog' }).focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus();
  });

  it('closes on Escape and gives focus back to the opener', () => {
    const onClose = vi.fn();
    const opener = openDialog({ onClose });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('closes on a backdrop click but not on a click inside the dialog', () => {
    const onClose = vi.fn();
    openDialog({ onClose });
    fireEvent.click(screen.getByRole('button', { name: 'First action' }));
    expect(onClose).not.toHaveBeenCalled();

    const backdrop = screen.getByRole('dialog').parentElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes from the close button', () => {
    const onClose = vi.fn();
    openDialog({ onClose });
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('answers the keyboard only in the dialog on top, and names a dialog without a title', () => {
    const closeLower = vi.fn();
    const closeUpper = vi.fn();
    const both = (upper) => (
      <>
        <Modal label="Editor" onClose={closeLower}><button>Lower</button></Modal>
        {upper && <Modal title="Sure?" onClose={closeUpper}><button>Upper</button></Modal>}
      </>
    );
    const { rerender } = render(both(false));
    expect(screen.getByRole('dialog', { name: 'Editor' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Close dialog' })).not.toBeInTheDocument();

    rerender(both(true));
    screen.getByRole('button', { name: 'Upper' }).focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect([closeUpper.mock.calls.length, closeLower.mock.calls.length]).toEqual([1, 0]);

    rerender(both(false));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(closeLower).toHaveBeenCalledTimes(1);
  });
});
