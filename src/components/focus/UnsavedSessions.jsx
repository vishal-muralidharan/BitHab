/** Says that focus sessions were not saved, and offers to try again. */
export default function UnsavedSessions({ count, isRetrying, onRetry }) {
  return (
    <div
      role="alert"
      style={{
        position: 'fixed', top: '1rem', left: '50%', transform: 'translateX(-50%)',
        zIndex: 4500, display: 'flex', alignItems: 'center', gap: '1rem',
        padding: '0.75rem 1rem', maxWidth: '90%',
        background: 'var(--surface-color)', color: 'var(--text-primary)',
        border: '1px solid var(--error-color)', borderRadius: 'var(--radius)'
      }}
    >
      <span>
        {count === 1
          ? 'Your last focus session could not be saved.'
          : `${count} focus sessions could not be saved.`}
      </span>
      <button
        type="button"
        id="retry-save-session"
        onClick={onRetry}
        disabled={isRetrying}
        style={{
          padding: '0.4rem 0.9rem', border: 'none', borderRadius: 'var(--radius)',
          background: 'var(--accent-primary)', color: 'var(--bg-primary)', cursor: 'pointer', fontWeight: 600
        }}
      >
        {isRetrying ? 'Retrying...' : 'Retry'}
      </button>
    </div>
  );
}
