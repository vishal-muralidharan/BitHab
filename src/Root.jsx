import { lazy, Suspense } from 'react';
import App from './App.jsx';
import ErrorBoundary from './components/common/ErrorBoundary';
import { FeatureFlagProvider } from './context/FeatureFlagContext';
import { isAdminPath } from './admin/isAdminPath';

// The admin area is a separate app with its own sign in. Visitors of BitHab never download it.
const Admin = lazy(() => import('./admin'));

export default function Root() {
  if (isAdminPath(window.location.pathname)) {
    return (
      <ErrorBoundary>
        <Suspense fallback={null}><Admin /></Suspense>
      </ErrorBoundary>
    );
  }
  return (
    <FeatureFlagProvider>
      <App />
    </FeatureFlagProvider>
  );
}
