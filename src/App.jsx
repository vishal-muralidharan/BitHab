import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/layout/Layout';
import ErrorBoundary from './components/common/ErrorBoundary';
import Feature, { FeaturePage } from './components/common/Feature';

import PublicLegalLayout from './components/layout/PublicLegalLayout';
import TermsAgreementModal from './components/layout/TermsAgreementModal';
import ReminderAlerts from './components/schedule/ReminderAlerts';

import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ActivityProvider } from './context/ActivityContext';
import { GoalProvider } from './context/GoalContext';
import { NoteProvider } from './context/NoteContext';
import { ReminderProvider } from './context/ReminderContext';
import { ScheduleProvider } from './context/ScheduleContext';
import { ListProvider } from './context/ListContext';
import { FocusProvider } from './context/FocusContext';
import { useScrollToTop } from './hooks/useScrollToTop';
import { Navigate } from 'react-router-dom';

// Each page is downloaded the first time it is opened
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Activities = lazy(() => import('./pages/Activities'));
const Goals = lazy(() => import('./pages/Goals'));
const Notes = lazy(() => import('./pages/Notes'));
const Reminders = lazy(() => import('./pages/Reminders'));
const Focus = lazy(() => import('./pages/Focus'));
const Themes = lazy(() => import('./pages/Themes'));
const Lists = lazy(() => import('./pages/Lists'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Analytics = lazy(() => import('./pages/Analytics'));
const DeepFocus = lazy(() => import('./pages/DeepFocus'));
const ScheduleActivities = lazy(() => import('./pages/ScheduleActivities'));
const Search = lazy(() => import('./pages/Search'));
const History = lazy(() => import('./pages/History'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const DPDPPage = lazy(() => import('./pages/DPDP'));
const NotFound = lazy(() => import('./pages/NotFound'));
const PrivacyPage = lazy(() => import('./pages/Privacy'));
const TermsPage = lazy(() => import('./pages/Terms'));
const TermsAndConditionsPage = lazy(() => import('./pages/TermsAndConditions'));

function Spinner() {
  return (
    <div className="auth-loading" role="status">Loading...</div>
  );
}

function ScrollToTop() {
  useScrollToTop();
  return null;
}

function PrivateRoute({ children }) {
  const { currentUser, loading } = useAuth();
  
  if (loading) {
    return <Spinner />;
  }

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

function App() {
  return (
    <ErrorBoundary>
    <AuthProvider>
      <ActivityProvider>
        <GoalProvider>
          <NoteProvider>
            <ReminderProvider>
              <ScheduleProvider>
                <ListProvider>
                  <FocusProvider>
                    <ThemeProvider>
                      <BrowserRouter>
                        <ScrollToTop />
                        <TermsAgreementModal />
                        {/* For the pages outside the layout */}
                        <Suspense fallback={<Spinner />}>
                        <Routes>
              {/* Auth routes without Layout */}
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Feature flag="signup" fallback={<Navigate to="/login" replace />}><Register /></Feature>} />
              
              <Route path="/reset-password" element={<ResetPassword />} />

              {/* Public Legal routes with PublicLegalLayout */}
              <Route path="/privacy" element={<PublicLegalLayout><PrivacyPage /></PublicLegalLayout>} />
              <Route path="/terms" element={<PublicLegalLayout><TermsPage /></PublicLegalLayout>} />
              <Route path="/terms-and-conditions" element={<PublicLegalLayout><TermsAndConditionsPage /></PublicLegalLayout>} />
              
              <Route path="/*" element={
              <PrivateRoute>
                {/* Outside the layout, so that it shows on the focus pages too */}
                <Feature flag="reminders"><Feature flag="reminderAlerts"><ReminderAlerts /></Feature></Feature>
                <Layout>
                  {/* Inside the layout, so the header and navigation stay while a page loads */}
                  <Suspense fallback={<Spinner />}>
                  <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/activities" element={<Activities />} />
                    <Route path="/goals" element={<FeaturePage flag="goals"><Goals /></FeaturePage>} />
                    <Route path="/notes" element={<FeaturePage flag="notes"><Notes /></FeaturePage>} />
                    <Route path="/reminders" element={<FeaturePage flag="reminders"><Reminders /></FeaturePage>} />
                    <Route path="/focus" element={<FeaturePage flag="focus"><Focus /></FeaturePage>} />
                    <Route path="/themes" element={<FeaturePage flag="themes"><Themes /></FeaturePage>} />
                    <Route path="/lists" element={<FeaturePage flag="lists"><Lists /></FeaturePage>} />
                    <Route path="/analytics" element={<FeaturePage flag="focus"><FeaturePage flag="focusInsights"><Analytics /></FeaturePage></FeaturePage>} />
                    <Route path="/deep-focus" element={<FeaturePage flag="focus"><FeaturePage flag="deepFocus"><DeepFocus /></FeaturePage></FeaturePage>} />
                    <Route path="/schedule-activities" element={<FeaturePage flag="scheduleActivities"><ScheduleActivities /></FeaturePage>} />
                    <Route path="/history" element={<FeaturePage flag="history"><History /></FeaturePage>} />
                    <Route path="/search" element={<FeaturePage flag="search"><Search /></FeaturePage>} />
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route path="/dpdp" element={<DPDPPage />} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                  </Suspense>
                </Layout>
              </PrivateRoute>
            } />
          </Routes>
                        </Suspense>
                      </BrowserRouter>
                    </ThemeProvider>
                  </FocusProvider>
                </ListProvider>
              </ScheduleProvider>
            </ReminderProvider>
          </NoteProvider>
        </GoalProvider>
      </ActivityProvider>
    </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
