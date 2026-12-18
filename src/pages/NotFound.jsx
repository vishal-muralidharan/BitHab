import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div style={{ maxWidth: '28rem', margin: '4rem auto', padding: '2rem', textAlign: 'center', color: 'var(--text-primary)' }}>
      <h1 style={{ fontSize: '1.6rem', marginBottom: '0.75rem' }}>Page not found</h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
        The page you are looking for does not exist or was moved.
      </p>
      <Link to="/" style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>Go to the dashboard</Link>
    </div>
  );
}
