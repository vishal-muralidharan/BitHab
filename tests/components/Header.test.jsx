import { render, screen, act, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Header from '../../src/components/layout/Header';
import { AuthProvider } from '../../src/context/AuthContext';
import { ThemeProvider } from '../../src/context/ThemeContext';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as auth from '../../src/api/auth';

describe('Header', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders logo, navigation links, theme toggle, and logout button', () => {
    render(
      <MemoryRouter initialEntries={['/activities']}>
        <AuthProvider>
          <ThemeProvider>
            <Header />
          </ThemeProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getAllByAltText('BitHab Logo')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Activities' })).toHaveClass('active');
    expect(screen.getByRole('link', { name: 'Goals' })).not.toHaveClass('active');
    expect(screen.getByRole('link', { name: 'Notes' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reminders' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Focus' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More options' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Logout' })).toBeInTheDocument();
  });

  it('toggles dark/light mode when theme button is clicked', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <ThemeProvider>
            <Header />
          </ThemeProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const themeBtn = screen.getByRole('button', { name: 'Toggle dark/light mode' });
    await act(async () => {
      themeBtn.click();
    });

    expect(document.documentElement.getAttribute('data-theme-mode')).toBe('light');
  });

  it('triggers logout and redirects to /login when logout button is clicked', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <ThemeProvider>
            <Header />
            <Routes>
              <Route path="/" element={<div data-testid="home">Home</div>} />
              <Route path="/login" element={<div data-testid="login">Login Page</div>} />
            </Routes>
          </ThemeProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const logoutBtn = screen.getByRole('button', { name: 'Logout' });
    await act(async () => {
      logoutBtn.click();
    });

    expect(auth.signOut).toHaveBeenCalled();
    expect(screen.getByTestId('login')).toBeInTheDocument();
  });

  function renderHeader() {
    render(
      <MemoryRouter initialEntries={['/activities']}>
        <AuthProvider>
          <ThemeProvider>
            <Header />
          </ThemeProvider>
        </AuthProvider>
      </MemoryRouter>
    );
    return screen.getByRole('button', { name: 'More options' });
  }

  it('opens and closes the More menu from the button, which says whether it is open', () => {
    const more = renderHeader();
    expect(more).toHaveAttribute('aria-haspopup', 'true');
    expect(more).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(more.parentElement).toHaveClass('open');

    fireEvent.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(more.parentElement).not.toHaveClass('open');
  });

  it('closes the More menu on Escape and returns focus from a menu link to the button', () => {
    const more = renderHeader();
    fireEvent.click(more);
    screen.getByRole('link', { name: 'Lists' }).focus();

    fireEvent.keyDown(document.activeElement, { key: 'Escape' });

    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(more).toHaveFocus();
  });

  it('closes the More menu on a press outside it, not on one inside', () => {
    const more = renderHeader();
    fireEvent.click(more);

    fireEvent.mouseDown(screen.getByRole('link', { name: 'Themes' }));
    expect(more).toHaveAttribute('aria-expanded', 'true');

    fireEvent.mouseDown(document.body);
    expect(more).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes the More menu when one of its links is chosen', () => {
    const more = renderHeader();
    fireEvent.click(more);

    fireEvent.click(screen.getByRole('link', { name: 'Themes' }));

    expect(more).toHaveAttribute('aria-expanded', 'false');
  });

  it('renders only logo, insights and deep focus buttons without nav links on /focus route', () => {
    render(
      <MemoryRouter initialEntries={['/focus']}>
        <AuthProvider>
          <ThemeProvider>
            <Header />
          </ThemeProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    // Nav links must not be present
    expect(screen.queryByRole('link', { name: 'Focus' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Activities' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Goals' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Logout' })).not.toBeInTheDocument();

    // Logo is present
    expect(screen.getAllByAltText('BitHab Logo')).toHaveLength(2);

    // Insights and Deep Focus action buttons are present
    expect(screen.getByRole('button', { name: 'Insights' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deep Focus' })).toBeInTheDocument();
  });
});
