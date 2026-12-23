import { Component } from 'react';
import { reportError } from '../../utils/reportError';

const cardStyle = {
  maxWidth: '28rem',
  margin: '4rem auto',
  padding: '2rem',
  textAlign: 'center',
  background: 'var(--bg-secondary)',
  color: 'var(--text-primary)',
  border: '1px solid var(--border-color)',
  borderRadius: 'var(--radius)',
  boxShadow: 'var(--shadow)'
};

const buttonStyle = {
  marginTop: '1rem',
  padding: '0.6rem 1.4rem',
  background: 'var(--accent-primary)',
  color: 'var(--bg-primary)',
  border: 'none',
  borderRadius: 'var(--radius)',
  fontWeight: 600,
  cursor: 'pointer'
};

/**
 * Catches errors thrown while rendering the app and shows a fallback card instead of a blank page.
 * It does not use any context, so it still renders when a provider is what failed.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Unhandled render error:', error, info?.componentStack);
    reportError(error, { source: 'ErrorBoundary', componentStack: info?.componentStack });
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div style={cardStyle} role="alert">
        <h1 style={{ fontSize: '1.4rem', marginBottom: '0.75rem' }}>Something went wrong</h1>
        <p style={{ color: 'var(--text-secondary)' }}>
          BitHab hit an unexpected problem. Your saved data is safe. Reload the page to try again.
        </p>
        <button type="button" style={buttonStyle} onClick={this.handleReload}>Reload</button>
      </div>
    );
  }
}
