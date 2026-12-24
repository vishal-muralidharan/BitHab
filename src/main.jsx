import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fortawesome/fontawesome-free/css/all.min.css'
import '@fontsource/geist/300.css'
import '@fontsource/geist/400.css'
import '@fontsource/geist/500.css'
import '@fontsource/geist/600.css'
import '@fontsource/geist/700.css'
import './assets/css/style.css'
import './assets/css/themes.css'
import './assets/css/custom-dialogs.css'
import './assets/css/auth.css'
import './assets/css/dashboard.css'
import './assets/css/notes.css'
import './assets/css/focus.css'
import './assets/css/clock.css'
import './assets/css/deep-focus.css'
import './assets/css/lists.css'
import './assets/css/management.css'
import './assets/css/schedule.css'
import './assets/css/legal.css'
import App from './App.jsx'
import { registerGlobalErrorHandlers, setErrorReporter } from './utils/reportError'
import { createSentryReporter } from './utils/sentryReporter'

if (import.meta.env.SENTRY_DSN) setErrorReporter(createSentryReporter(import.meta.env.SENTRY_DSN))
registerGlobalErrorHandlers()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
