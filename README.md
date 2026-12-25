# BitHab

Personal habit and productivity tracking web application with interactive calendar scheduling, hierarchical goals, and customizable focus sessions.

**Live app:** https://bithab.netlify.app

## Features

- 📅 **Dashboard** with an activity calendar, what is due on a day, a note for the day, goals and upcoming reminders.
- 🔁 **Activities** with sub-activities, an archive, daily logging and weekly, monthly or every-N-days schedules, with or without an end date.
- 🔥 **Streaks and history**: current and best streak, 30-day rate and the past year of each habit.
- 🎯 **Goals** broken into subgoals that you tick off, with an optional target date.
- ⏰ **Reminders** with a date and time, once or repeating, to tick off when done or to save as a calendar file. Alerts, and browser notifications if you turn them on, show while BitHab is open.
- 📝 **Notes**, one per day or general.
- ✅ **Lists**: checklist, to-do, numbered or bulleted.
- ⏱️ **Focus** with subjects and tasks, a full screen countdown timer and analytics of past sessions.
- 🎨 **6 themes**, each in light and dark.
- 🔍 **Search** in notes, lists, goals, habits and reminders.
- 👤 **Your account**: change your name or password.
- 🔒 **Your data**: export it as JSON, restore what is missing from an export, or delete your account.

## Tech Stack

- React 19
- Vite 8
- React Router 7
- Firebase Authentication and Cloud Firestore
- Netlify Functions and Firebase Admin SDK
- Vanilla CSS with CSS custom properties
- Vitest and React Testing Library
- Oxlint

## Getting Started

### Prerequisites

- Node.js version 24 or later
- npm

### Install

Install dependencies with npm:

```bash
npm install
```

Or run:

```bash
npm ci
```

### Environment Variables

Configure these environment variables in your environment or local configuration:

- `FIREBASE_API_KEY`
- `FIREBASE_APP_ID`
- `FIREBASE_AUTH_DOMAIN`
- `FIREBASE_MESSAGING_SENDER_ID`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_SERVICE_ACCOUNT`
- `FIREBASE_STORAGE_BUCKET`
- `SENTRY_DSN`

`FIREBASE_SERVICE_ACCOUNT` is used only by the account-deletion function. It holds the service-account JSON, which must include `project_id`, `client_email` and `private_key`. Without a valid value, account deletion answers "Server is not configured".

`SENTRY_DSN` is optional. When it is set, client errors and the log lines of the account-deletion function go to Sentry, without personal data. Set it for builds and for functions, in the Production context only. Without it, nothing is sent.

Do not commit secret values or environment files to version control.

### Run

Start the local development server:

```bash
npm run dev
```

Open `http://localhost:5173` in your browser.

## Scripts

Every command matches a script in `package.json` or a command on the project card:

- `npm run dev`: starts the Vite development server.
- `npm run build`: generates the Firebase configuration and builds the production bundle with Vite.
- `npm run lint`: runs static code analysis with Oxlint.
- `npm run test`: runs the Vitest test suite.
- `npm run test:rules`: tests `firestore.rules` in the local Firestore emulator. It needs Java 21 and never contacts a real project.
- `npm run preview`: previews the production build locally.

## Tests

The project uses Vitest with React Testing Library and JSDOM, covering components, context providers and page flows.

Run the test suite:

```bash
npm run test
```

Run the linter:

```bash
npm run lint
```

## Project Structure

```text
BitHab/
├── config/             # Build-time Firebase configuration generator
├── docs/               # Data inventory and audit notes
├── netlify/
│   ├── functions/      # Serverless function for account deletion
│   └── lib/            # Error reporting for the function
├── public/             # Static web assets and redirect rules
├── src/
│   ├── admin/          # Admin area: its own sign in and the feature flags page
│   ├── api/            # API client helpers
│   ├── assets/         # CSS design tokens, global styles, and images
│   ├── components/     # Reusable UI, layout and dashboard components
│   ├── config/         # Firebase client initialization
│   ├── context/        # React context providers for app state
│   ├── hooks/          # Shared React hooks
│   ├── pages/          # Application route views
│   ├── utils/          # Dates, ids and error reporting
│   ├── App.jsx         # Root router component
│   └── main.jsx        # Application entry point
├── scripts/            # Script that gives an account the admin claim
├── tests/              # Vitest test suites and setup files
├── firebase.json       # Rules file and emulator ports for the Firebase CLI
├── firestore.rules     # Firestore security rules
├── index.html          # HTML entry point
├── netlify.toml        # Netlify deployment configuration
├── package.json        # Project dependencies and scripts
└── vite.config.js      # Vite and Vitest configuration
```

## Feature flags

Every feature except activities can be switched on or off for everyone, without a deploy.

- **Change a flag:** open `/admin/login` and sign in with an admin account. This sign in is separate from BitHab and ends when the tab closes.
- **Add a flag:** add 1 entry to `src/utils/featureFlags.js`, then check it where the feature is shown, with `isEnabled('yourKey')` or `<Feature flag="yourKey">`. The admin page lists it by itself. A test fails when a flag is never checked.
- **Defaults:** when a flag was never saved, or Firestore cannot be reached, the default in that file counts.
- **What stays:** a flag hides a feature and keeps its data. Activities, sign in, sign out, the legal pages, data export and account deletion have no flag.

The flags are saved in `system_config/feature_flags`. The admin page and the Firestore rules both check the `admin` claim of the account. To give it to an account that has a password, copy the User ID from its Settings page and run the script. The first command only shows what would change:

```bash
node scripts/set-admin-claim.js USER_ID --dry-run
```

```bash
FIREBASE_SERVICE_ACCOUNT="$(cat serviceAccount.json)" node scripts/set-admin-claim.js USER_ID
```

Never commit the service account file.

To try flags without changing them for real people, start the emulators and point the app at them:

```bash
npx firebase-tools emulators:start --only auth,firestore --project demo-bithab
```

```bash
VITE_USE_EMULATORS=true npm run dev
```

## Deployment

The application deploys to Netlify.

- Build command: `node config/generate-firebase-config.js`
- Publish directory: `dist`
- Serverless functions directory: `netlify/functions`
- Client side routing: configured via `netlify.toml` with redirect rules pointing `/*` to `/index.html` with status 200.
- Database rules: a deployment does not publish `firestore.rules`. Run `npx firebase-tools deploy --only firestore:rules --project <project id>` after they change.
- Security headers: set in `netlify.toml`. A new outside address, such as a font host or an API, must be added to the content security policy there, or browsers block it.

## Author and License

Created by Vishal Muralidharan.

Distributed under the MIT License. Copyright (c) 2025 Vishal Muralidharan.
