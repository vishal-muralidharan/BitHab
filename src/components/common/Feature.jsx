import { Link } from 'react-router-dom';
import { useFeatureFlags } from '../../context/FeatureFlagContext';

// It has its own background, because the focus pages have a bright one
function FeatureOff() {
  return (
    <div style={{ maxWidth: '28rem', margin: '4rem auto', padding: '2rem', textAlign: 'center', color: 'var(--text-primary)', background: 'var(--surface-color)', borderRadius: 'var(--radius)' }}>
      <h1 style={{ fontSize: '1.6rem', marginBottom: '0.75rem' }}>This page is off for now</h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
        Your data is kept. Try again later.
      </p>
      <Link to="/" style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>Go to the dashboard</Link>
    </div>
  );
}

/** Shows its children only while the flag is on. */
export default function Feature({ flag, fallback = null, children }) {
  const { isEnabled } = useFeatureFlags();
  return isEnabled(flag) ? children : fallback;
}

/** A page that says so when it is off, for people who still have its address. */
export function FeaturePage({ flag, children }) {
  return <Feature flag={flag} fallback={<FeatureOff />}>{children}</Feature>;
}
