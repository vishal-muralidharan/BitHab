import React, { useEffect, useState } from 'react';
import AdminLogin from './AdminLogin';
import FlagsPanel from './FlagsPanel';
import './admin.css';

/**
 * The admin area. It has its own sign in and none of the app's code, so no feature flag can hide it.
 *
 * @param {{ client: ReturnType<typeof import('./adminClient').createAdminClient>, flags: import('../utils/featureFlags').FeatureFlag[], name: string }} props
 */
export default function AdminApp({ client, flags, name }) {
  const [session, setSession] = useState({ status: 'loading' });

  useEffect(() => client.onSession(setSession), [client]);

  useEffect(() => {
    document.title = `${name} admin`;
  }, [name]);

  // The address follows the session, so a bookmark of either page works
  useEffect(() => {
    if (session.status === 'loading') return;
    const path = session.status === 'signedOut' ? '/admin/login' : '/admin';
    if (window.location.pathname !== path) window.history.replaceState(null, '', path);
  }, [session.status]);

  if (session.status === 'loading')
    return (
      <div className="fa-page">
        <p role="status">Loading...</p>
      </div>
    );
  if (session.status === 'signedOut') return <AdminLogin name={name} onSignIn={client.signIn} />;

  return (
    <div className="fa-page">
      <header className="fa-header">
        <div>
          <h1>{name} admin</h1>
          <p className="fa-muted">{session.email}</p>
        </div>
        <button type="button" className="fa-button" onClick={() => client.signOut()}>
          Sign out
        </button>
      </header>
      {session.status === 'admin' ? (
        <FlagsPanel client={client} flags={flags} />
      ) : (
        <main>
          <h2>No access</h2>
          <p>This account is not an admin. Sign out and use an admin account.</p>
        </main>
      )}
    </div>
  );
}
