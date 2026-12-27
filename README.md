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
- Supabase Auth and Postgres, with row level security
- Vercel, with one function for account deletion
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

Copy `.env.example` to `.env` and fill in the values:

- `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`: the Supabase project. Both are public, they are part of the page.
- `SUPABASE_SECRET_KEY`: only for the account-deletion function and the scripts. It passes every access rule, so it must never reach the browser. Without it, account deletion answers "Server is not configured".
- `SENTRY_DSN`: optional. When it is set, client errors and the log lines of the account-deletion function go to Sentry, without personal data. Set it in the Production environment only. Without it, nothing is sent.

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
- `npm run build`: builds the production bundle with Vite.
- `npm run lint`: runs static code analysis with Oxlint.
- `npm run test`: runs the Vitest test suite.
- `npm run preview`: previews the production build locally.

## Tests

The project uses Vitest with React Testing Library and JSDOM, covering components, context providers and page flows. `tests/db` runs the real files of `supabase/migrations` in a Postgres inside the test process, so the access rules are tested without a Supabase project.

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
├── api/                # Vercel function for account deletion, and its error reporting
├── docs/               # Data inventory, the move to Supabase and audit notes
├── public/             # Static web assets
├── src/
│   ├── admin/          # Admin area: its own sign in and the feature flags page
│   ├── api/            # Data and sign-in adapters for Supabase, export and restore
│   ├── assets/         # CSS design tokens, global styles, and images
│   ├── components/     # Reusable UI, layout and dashboard components
│   ├── config/         # Supabase client and legal versions
│   ├── context/        # React context providers for app state
│   ├── hooks/          # Shared React hooks
│   ├── pages/          # Application route views
│   ├── utils/          # Dates, ids and error reporting
│   ├── App.jsx         # Root router component
│   └── main.jsx        # Application entry point
├── scripts/            # Admin claim, and the export, import and check of the move from Firebase
├── supabase/migrations # Tables, access policies and the write function
├── tests/              # Vitest test suites and setup files
├── index.html          # HTML entry point
├── package.json        # Project dependencies and scripts
├── vercel.json         # Vercel routes and security headers
└── vite.config.js      # Vite and Vitest configuration
```

## Feature flags

Every feature except activities can be switched on or off for everyone, without a deploy.

- **Change a flag:** open `/admin/login` and sign in with an admin account. This sign in is separate from BitHab and ends when the tab closes.
- **Add a flag:** add 1 entry to `src/utils/featureFlags.js`, then check it where the feature is shown, with `isEnabled('yourKey')` or `<Feature flag="yourKey">`. The admin page lists it by itself. A test fails when a flag is never checked.
- **Defaults:** when a flag was never saved, or the database cannot be reached, the default in that file counts.
- **What stays:** a flag hides a feature and keeps its data. Activities, sign in, sign out, the legal pages, data export and account deletion have no flag.

The flags are saved in `system_config/feature_flags`. The admin page and the database policies both check `admin` in the `app_metadata` of the account. To give it to an account that has a password, copy the User ID from its Settings page and run the script. The first command only shows what would change:

```bash
node scripts/set-admin-claim.js USER_ID --dry-run
```

```bash
node --env-file=.env scripts/set-admin-claim.js USER_ID
```

To try flags without changing them for real people, use a second Supabase project in your `.env`.

## Deployment

The application deploys to Vercel, and the data is in Supabase. [docs/move-to-supabase.md](docs/move-to-supabase.md) describes how both are set up, and how the accounts and the data come over from Firebase.

- Build command and output: `npm run build` and `dist`, set in `vercel.json`. A build stops when the two `VITE_SUPABASE_` variables are missing.
- Function: `api/delete-account.js`, at `/api/delete-account`.
- Client side routing: every address outside of `/api/` answers with `index.html`.
- Database: a deployment does not run `supabase/migrations`. Run a new file there once, in the SQL Editor of the project.
- Security headers: set in `vercel.json`. A new outside address, such as a font host or an API, must be added to the content security policy there, or browsers block it.

## Author and License

Created by Vishal Muralidharan.

Distributed under the MIT License. Copyright (c) 2025 Vishal Muralidharan.
