import { render, screen, act, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import ErrorBoundary from '../../src/components/common/ErrorBoundary';
import NotFound from '../../src/pages/NotFound';
import { setErrorReporter } from '../../src/utils/reportError';
import App from '../../src/App';

function Broken() {
  throw new Error('render failed');
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('renders its children when nothing throws', () => {
    render(
      <ErrorBoundary>
        <p>All good</p>
      </ErrorBoundary>
    );

    expect(screen.getByText('All good')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a fallback card with an alert role and a Reload button when a child throws', () => {
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    expect(console.error).toHaveBeenCalled();
  });

  it('passes a caught render error to the error reporter', () => {
    const send = vi.fn();
    setErrorReporter(send);

    try {
      render(
        <ErrorBoundary>
          <Broken />
        </ErrorBoundary>
      );

      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'render failed' }),
        expect.objectContaining({ source: 'ErrorBoundary' })
      );
    } finally {
      setErrorReporter();
    }
  });

  it('reloads the page when Reload is clicked', () => {
    const reload = vi.fn();
    const original = window.location;
    Object.defineProperty(window, 'location', { configurable: true, value: { ...original, reload } });

    try {
      render(
        <ErrorBoundary>
          <Broken />
        </ErrorBoundary>
      );
      fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: original });
    }
  });
});

describe('NotFound', () => {
  it('renders a not-found message with a link home', () => {
    render(
      <MemoryRouter>
        <NotFound />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the dashboard' })).toHaveAttribute('href', '/');
  });

  it('is shown by the app for an unknown path', async () => {
    window.history.pushState({}, '', '/this-page-does-not-exist');

    await act(async () => {
      render(<App />);
    });

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    window.history.pushState({}, '', '/');
  });
});
