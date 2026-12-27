import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as firestore from '../../src/api/documents';
import TermsAgreementModal from '../../src/components/layout/TermsAgreementModal';
import { AuthProvider } from '../../src/context/AuthContext';
import { CURRENT_TERMS_VERSION } from '../../src/config/legal';

let answer;
const stored = (data) => ({ exists: () => Boolean(data), data: () => data });
const dialog = () => screen.queryByRole('dialog');
const settle = (run) => act(async () => { run(); });

function open() {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/']}>
        <button type="button">behind the dialog</button>
        <TermsAgreementModal />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('the consent dialog waits for the stored answer and holds focus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firestore.getDoc.mockImplementation(() => new Promise((resolve, reject) => { answer = { resolve, reject }; }));
  });

  it('does not flash for a user who already accepted', async () => {
    open();
    expect(dialog()).not.toBeInTheDocument();

    await settle(() => answer.resolve(stored({ agreed_to_terms: true, terms_version: CURRENT_TERMS_VERSION })));

    expect(dialog()).not.toBeInTheDocument();
  });

  it('asks once the answer shows no consent', async () => {
    open();
    await settle(() => answer.resolve(stored(undefined)));

    expect(dialog()).toBeInTheDocument();
  });

  it('asks when the answer cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    open();
    await settle(() => answer.reject(new Error('offline')));

    expect(dialog()).toBeInTheDocument();
  });

  it('keeps the keyboard inside, and Escape does not close it', async () => {
    open();
    await settle(() => answer.resolve(stored(undefined)));
    const card = dialog().querySelector('.terms-modal-card');
    const first = screen.getByRole('link', { name: /Terms of Service/i });
    const last = screen.getByRole('button', { name: 'Sign out' });
    expect(card).toHaveFocus();

    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(first).toHaveFocus();

    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();

    screen.getByRole('button', { name: 'behind the dialog' }).focus();
    fireEvent.keyDown(document.activeElement, { key: 'Tab' });
    expect(first).toHaveFocus();

    fireEvent.keyDown(first, { key: 'Escape' });
    expect(dialog()).toBeInTheDocument();
  });
});
