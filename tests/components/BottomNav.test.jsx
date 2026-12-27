import { readFileSync } from 'node:fs';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Link } from 'react-router-dom';
import BottomNav from '../../src/components/layout/BottomNav';
import { AuthProvider } from '../../src/context/AuthContext';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as auth from '../../src/api/auth';

describe('BottomNav', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders bottom navigation tabs and marks active item', () => {
    render(
      <MemoryRouter initialEntries={['/goals']}>
        <AuthProvider>
          <BottomNav />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: /Home/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Activities/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Goals/i })).toHaveClass('active');
    expect(screen.getByRole('link', { name: /Reminders/i })).toBeInTheDocument();
    expect(screen.getByText('More')).toBeInTheDocument();
  });

  it('highlights More when on sub-routes like /notes, /themes, /lists', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/notes']}>
        <AuthProvider>
          <BottomNav />
        </AuthProvider>
      </MemoryRouter>
    );

    const moreItem = screen.getByText('More').closest('.bottom-nav-item');
    expect(moreItem).toHaveClass('active');
    unmount();

    render(
      <MemoryRouter initialEntries={['/themes']}>
        <AuthProvider>
          <BottomNav />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByText('More').closest('.bottom-nav-item')).toHaveClass('active');
  });

  it('triggers logout from bottom nav dropdown', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <BottomNav />
          <Routes>
            <Route path="/" element={<div>Home</div>} />
            <Route path="/login" element={<div data-testid="login-redirect">Logged Out</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    const logoutBtn = screen.getByRole('button', { name: /Logout/i });
    await act(async () => {
      logoutBtn.click();
    });

    expect(auth.signOut).toHaveBeenCalled();
    expect(screen.getByTestId('login-redirect')).toBeInTheDocument();
  });

  it('closes the More dropdown on a route change and keeps it closed when coming back', async () => {
    render(
      <MemoryRouter initialEntries={['/notes']}>
        <AuthProvider>
          <BottomNav />
          <Link to="/goals">to goals</Link>
          <Link to="/notes">to notes</Link>
        </AuthProvider>
      </MemoryRouter>
    );
    const more = () => screen.getByRole('button', { name: /More navigation options/i });
    expect(more()).toHaveAttribute('aria-expanded', 'false');
    await act(async () => { more().click(); });
    expect(more()).toHaveAttribute('aria-expanded', 'true');
    await act(async () => { screen.getByText('to goals').click(); });
    expect(more()).toHaveAttribute('aria-expanded', 'false');
    await act(async () => { screen.getByText('to notes').click(); });
    expect(more()).toHaveAttribute('aria-expanded', 'false');
  });

  it('does not show the More menu while it is only pressed, because Safari on iPhone then sends no click', () => {
    const css = readFileSync('src/assets/css/dashboard.css', 'utf8');
    expect(css).toContain('.more-bottom-nav.open .more-bottom-dropdown');
    expect(css).not.toMatch(/\.more-bottom-nav:(active|hover)[^,{]*\.more-bottom-dropdown/);
  });
});
