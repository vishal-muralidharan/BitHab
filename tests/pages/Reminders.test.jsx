import { render, screen, act, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Reminders from '../../src/pages/Reminders';
import { ReminderProvider } from '../../src/context/ReminderContext';
import { AuthProvider } from '../../src/context/AuthContext';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getDoc, onSnapshot, setDoc } from '../../src/api/documents';

describe('Reminders Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders reminders header, empty state, opens datetime modal and creates a reminder', async () => {
    render(
      <MemoryRouter initialEntries={['/reminders']}>
        <AuthProvider>
          <ReminderProvider>
            <Reminders />
          </ReminderProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    expect(screen.getByRole('heading', { level: 1, name: 'Reminders' })).toBeInTheDocument();
    expect(screen.getByText('No reminders set. Add one to get started.')).toBeInTheDocument();

    // Click "Add New Reminder" button
    const openBtn = screen.getByRole('button', { name: /Add New Reminder/i });
    await act(async () => {
      openBtn.click();
    });

    const dialog = screen.getByRole('dialog', { name: 'Add New Reminder' });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await act(async () => {
      openBtn.click();
    });

    const input = screen.getByPlaceholderText('What would you like to be reminded about?');
    fireEvent.change(input, { target: { value: 'Annual Doctor Checkup' } });

    // Select Tomorrow quick button
    const tomorrowBtn = screen.getByRole('button', { name: 'Tomorrow' });
    fireEvent.click(tomorrowBtn);

    await act(async () => {
      screen.getByRole('button', { name: 'Add Reminder' }).click();
    });

    expect(screen.getByText('Annual Doctor Checkup')).toBeInTheDocument();
  });

  it('takes a reminder for today after 23:00', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 20, 23, 30));
    try {
      render(
        <MemoryRouter initialEntries={['/reminders']}>
          <AuthProvider>
            <ReminderProvider>
              <Reminders />
            </ReminderProvider>
          </AuthProvider>
        </MemoryRouter>
      );
      await act(async () => {});
      fireEvent.click(screen.getByRole('button', { name: /Add New Reminder/i }));
      fireEvent.change(screen.getByLabelText('Reminder details'), { target: { value: 'Lock the door' } });
      fireEvent.click(screen.getByRole('button', { name: 'Today' }));
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Add Reminder' })); });

      expect(screen.queryByText('Please select a future date and time')).not.toBeInTheDocument();
      expect(screen.getByText(/^Today at 11:59/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens edit modal and updates reminder content', async () => {
    render(
      <MemoryRouter initialEntries={['/reminders']}>
        <AuthProvider>
          <ReminderProvider>
            <Reminders />
          </ReminderProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    // Open add modal and add reminder
    await act(async () => {
      screen.getByRole('button', { name: /Add New Reminder/i }).click();
    });

    const input = screen.getByPlaceholderText('What would you like to be reminded about?');
    fireEvent.change(input, { target: { value: 'Buy Groceries' } });

    await act(async () => {
      screen.getByRole('button', { name: 'Add Reminder' }).click();
    });

    // Open edit modal
    const editBtn = screen.getByRole('button', { name: 'Edit reminder' });
    await act(async () => {
      editBtn.click();
    });

    expect(screen.getByText('Edit Reminder')).toBeInTheDocument();
    const modalInput = screen.getByDisplayValue('Buy Groceries');
    fireEvent.change(modalInput, { target: { value: 'Buy Organic Groceries' } });

    await act(async () => {
      screen.getByRole('button', { name: 'Save Changes' }).click();
    });

    expect(screen.getByText('Buy Organic Groceries')).toBeInTheDocument();
  });

  describe('editing an expired reminder', () => {
    // Put back the defaults from tests/setup.js after this group seeds its own snapshot
    afterEach(() => {
      onSnapshot.mockImplementation((_ref, callback) => {
        callback({ exists: () => true, data: () => ({}) });
        return vi.fn();
      });
      getDoc.mockResolvedValue({ exists: () => false, data: () => ({ agreed_to_terms: true }) });
    });

    const expired = { id: 'r1', text: 'Pay rent', date: '2020-01-01', time: '08:00', completed: false, createdAt: 1 };

    async function openExpiredEditor() {
      onSnapshot.mockImplementation((_ref, callback) => {
        callback({ exists: () => true, data: () => ({ reminders: [expired] }) });
        return vi.fn();
      });
      getDoc.mockResolvedValue({ exists: () => true, data: () => ({ reminders: [expired] }) });
      render(
        <MemoryRouter initialEntries={['/reminders']}>
          <AuthProvider>
            <ReminderProvider>
              <Reminders />
            </ReminderProvider>
          </AuthProvider>
        </MemoryRouter>
      );
      await act(async () => {});
      await act(async () => {
        screen.getByRole('button', { name: 'Edit reminder' }).click();
      });
    }

    it('saves a text-only edit of an expired reminder without asking for a future date', async () => {
      await openExpiredEditor();

      fireEvent.change(screen.getByDisplayValue('Pay rent'), { target: { value: 'Pay rent and bills' } });
      await act(async () => {
        screen.getByRole('button', { name: 'Save Changes' }).click();
      });

      expect(screen.queryByText('Please select a future date and time')).not.toBeInTheDocument();
      expect(screen.getByText('Pay rent and bills')).toBeInTheDocument();
    });

    it('still requires a future date and time when the date is changed to a past one', async () => {
      await openExpiredEditor();

      fireEvent.change(screen.getByLabelText('Date:'), { target: { value: '2020-02-02' } });
      await act(async () => {
        screen.getByRole('button', { name: 'Save Changes' }).click();
      });

      expect(screen.getByText('Please select a future date and time')).toBeInTheDocument();
    });
  });

  it('prompts confirmation and deletes reminder on Yes', async () => {
    render(
      <MemoryRouter initialEntries={['/reminders']}>
        <AuthProvider>
          <ReminderProvider>
            <Reminders />
          </ReminderProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    await act(async () => {});

    // Open add modal and add reminder
    await act(async () => {
      screen.getByRole('button', { name: /Add New Reminder/i }).click();
    });

    const input = screen.getByPlaceholderText('What would you like to be reminded about?');
    fireEvent.change(input, { target: { value: 'Water Fern' } });

    await act(async () => {
      screen.getByRole('button', { name: 'Add Reminder' }).click();
    });

    // Delete
    const deleteBtn = screen.getByRole('button', { name: 'Delete reminder' });
    await act(async () => {
      deleteBtn.click();
    });

    expect(screen.getByText(/Are you sure you want to delete this reminder?/i)).toBeInTheDocument();

    await act(async () => {
      screen.getByRole('button', { name: 'Yes' }).click();
    });

    expect(screen.queryByText('Water Fern')).not.toBeInTheDocument();
  });

  it('closes the dialog and shows an alert when deleting a reminder fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <MemoryRouter initialEntries={['/reminders']}>
        <AuthProvider>
          <ReminderProvider>
            <Reminders />
          </ReminderProvider>
        </AuthProvider>
      </MemoryRouter>
    );
    await act(async () => {});

    await act(async () => {
      screen.getByRole('button', { name: /Add New Reminder/i }).click();
    });
    fireEvent.change(screen.getByPlaceholderText('What would you like to be reminded about?'), { target: { value: 'Water Fern' } });
    await act(async () => {
      screen.getByRole('button', { name: 'Add Reminder' }).click();
    });

    await act(async () => {
      screen.getByRole('button', { name: 'Delete reminder' }).click();
    });
    setDoc.mockRejectedValueOnce(new Error('write failed'));
    await act(async () => {
      screen.getByRole('button', { name: 'Yes' }).click();
    });

    expect(screen.queryByText(/Are you sure you want to delete this reminder?/i)).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not delete reminder. Please try again.');
    expect(screen.getByText('Water Fern')).toBeInTheDocument();
  });

  it.each([
    ['Asia/Kolkata', 0, 30],
    ['America/Los_Angeles', 23, 30]
  ])('offers the local tomorrow and today in %s', async (zone, hour, minute) => {
    vi.stubEnv('TZ', zone);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 14, hour, minute));
    render(
      <MemoryRouter initialEntries={['/reminders']}>
        <AuthProvider>
          <ReminderProvider>
            <Reminders />
          </ReminderProvider>
        </AuthProvider>
      </MemoryRouter>
    );
    await act(async () => {});

    fireEvent.click(screen.getByRole('button', { name: /Add New Reminder/i }));
    const dateInput = screen.getByLabelText('Date:');
    expect(dateInput).toHaveValue('2026-01-15');

    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(dateInput).toHaveValue('2026-01-14');
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
});
