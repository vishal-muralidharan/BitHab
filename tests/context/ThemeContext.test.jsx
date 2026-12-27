import { render, renderHook, screen, act } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../../src/context/ThemeContext';
import { AuthProvider } from '../../src/context/AuthContext';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as firebaseAuth from '../../src/api/auth';

function ThemeConsumer() {
  const { currentTheme, isDarkMode, toggleDarkMode, setTheme, themes } = useTheme();
  return (
    <div>
      <span data-testid="theme-name">{currentTheme}</span>
      <span data-testid="dark-mode">{isDarkMode ? 'dark' : 'light'}</span>
      <span data-testid="available-themes">{Object.keys(themes).join(',')}</span>
      <button onClick={toggleDarkMode}>Toggle Dark Mode</button>
      <button onClick={() => setTheme('evergreen-forest')}>Set Forest</button>
    </div>
  );
}

describe('ThemeContext', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-mode');
    document.documentElement.className = '';
    vi.clearAllMocks();
  });

  it('provides default theme (oceanic-depths) and dark mode', () => {
    render(
      <AuthProvider>
        <ThemeProvider>
          <ThemeConsumer />
        </ThemeProvider>
      </AuthProvider>
    );
    expect(screen.getByTestId('theme-name')).toHaveTextContent('oceanic-depths');
    expect(screen.getByTestId('dark-mode')).toHaveTextContent('dark');
    expect(screen.getByTestId('available-themes').textContent).toContain('oceanic-depths');
    expect(screen.getByTestId('available-themes').textContent).toContain('evergreen-forest');
  });

  it('toggles dark and light mode', async () => {
    render(
      <AuthProvider>
        <ThemeProvider>
          <ThemeConsumer />
        </ThemeProvider>
      </AuthProvider>
    );
    const button = screen.getByText('Toggle Dark Mode');

    await act(async () => {
      button.click();
    });

    expect(screen.getByTestId('dark-mode')).toHaveTextContent('light');
    expect(document.documentElement.getAttribute('data-theme-mode')).toBe('light');
    const stored = JSON.parse(localStorage.getItem('bithab-theme-preferences'));
    expect(stored.isDarkMode).toBe(false);
  });

  it('changes active theme to evergreen-forest', async () => {
    render(
      <AuthProvider>
        <ThemeProvider>
          <ThemeConsumer />
        </ThemeProvider>
      </AuthProvider>
    );
    const forestButton = screen.getByText('Set Forest');

    await act(async () => {
      forestButton.click();
    });

    expect(screen.getByTestId('theme-name')).toHaveTextContent('evergreen-forest');
    expect(document.documentElement.getAttribute('data-theme')).toBe('evergreen-forest');
    const stored = JSON.parse(localStorage.getItem('bithab-theme-preferences'));
    expect(stored.currentTheme).toBe('evergreen-forest');
  });

  it('does not write the theme cache again when the user signs out, so a cleared cache stays cleared', async () => {
    let authCallback;
    vi.spyOn(firebaseAuth, 'onAuthStateChanged').mockImplementationOnce((auth, cb) => {
      authCallback = cb;
      cb({ uid: 'test-user-123', email: 'test@bithab.local' });
      return vi.fn();
    });

    render(
      <AuthProvider>
        <ThemeProvider>
          <ThemeConsumer />
        </ThemeProvider>
      </AuthProvider>
    );
    await act(async () => {});
    expect(localStorage.getItem('bithab-theme-preferences')).not.toBeNull();

    // Account deletion clears the cache, then the user is signed out
    localStorage.removeItem('bithab-theme-preferences');
    await act(async () => {
      authCallback(null);
    });

    expect(localStorage.getItem('bithab-theme-preferences')).toBeNull();
  });

  it('keeps text readable on every background, in all themes', () => {
    const { themes } = renderHook(() => useTheme(), {
      wrapper: ({ children }) => <AuthProvider><ThemeProvider>{children}</ThemeProvider></AuthProvider>
    }).result.current;

    const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const mix = (top, under, share) => top.map((v, i) => v * share + under[i] * (1 - share));
    const luminance = color => color
      .map(v => v / 255)
      .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (a, b) => {
      const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
      return (high + 0.05) / (low + 0.05);
    };

    const tooLow = [];
    let checked = 0;
    Object.entries(themes).forEach(([name, theme]) => {
      ['lightMode', 'darkMode'].forEach(mode => {
        const [page, card, primary, secondary] = ['--background-color', '--surface-color', '--text-primary', '--text-secondary']
          .map(key => rgb(theme[mode][key]));
        // The last three are --bg-tertiary and --bg-hover in style.css
        const backgrounds = { page, card, raised: mix(primary, card, 0.08), hoverCard: mix([255, 255, 255], card, 0.05), hoverPage: mix([255, 255, 255], page, 0.05) };
        Object.entries(backgrounds).forEach(([where, background]) => {
          [primary, secondary].forEach((text, i) => {
            checked += 1;
            const ratio = contrast(text, background);
            if (ratio < 4.5) tooLow.push(`${name} ${mode} ${i ? 'secondary' : 'primary'} on ${where}: ${ratio.toFixed(2)}`);
          });
        });
      });
    });
    expect(checked).toBe(6 * 2 * 5 * 2);
    expect(tooLow).toEqual([]);
  });
});
