# Config Blueprint

Extracted environment variables, project scripts, and route mappings.

## Environment variables

- `FIRESTORE_EMULATOR_HOST` (referenced: `scripts/migrate/export.js:29`)
- `GOOGLE_APPLICATION_CREDENTIALS` (referenced: `scripts/migrate/export.js:33`)
- `MODE` (referenced: `src/utils/sentryReporter.js:50`)
- `SENTRY_DSN` (referenced: `src/main.jsx:25`)
- `SENTRY_DSN` (referenced: `.env.example:12`)
- `SENTRY_DSN` (referenced: `api/_lib/sentry.js:9`)
- `SENTRY_DSN` (referenced: `api/_lib/sentry.js:5`)
- `SUPABASE_SECRET_KEY` (referenced: `api/delete-account.js:24`)
- `SUPABASE_SECRET_KEY` (referenced: `.env.example:9`)
- `VERCEL` (referenced: `vite.config.js:5`)
- `VERCEL_ENV` (referenced: `api/_lib/sentry.js:10`)
- `VERCEL_PROJECT_PRODUCTION_URL` (referenced: `vite.config.js:11`)
- `VITE_SUPABASE_PUBLISHABLE_KEY` (referenced: `src/config/supabase.js:10`)
- `VITE_SUPABASE_PUBLISHABLE_KEY` (referenced: `.env.example:6`)
- `VITE_SUPABASE_URL` (referenced: `.env.example:5`)
- `VITE_SUPABASE_URL` (referenced: `api/delete-account.js:23`)
- `VITE_SUPABASE_URL` (referenced: `src/config/supabase.js:9`)
- `VITE_SUPABASE_URL` (referenced: `scripts/migrate/import.js:22`)

## Package scripts

- `build`: `vite build` (`package.json:1`)
- `check`: `npm run lint && npm run test && npm run check:rules` (`package.json:1`)
- `check:rules`: `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` (`package.json:1`)
- `dev`: `vite` (`package.json:1`)
- `lint`: `oxlint` (`package.json:1`)
- `preview`: `vite preview` (`package.json:1`)
- `test`: `vitest run` (`package.json:1`)
- `test:coverage`: `vitest run --coverage` (`package.json:1`)

## Routes

- No explicit server routes detected.

<!-- BEGIN CUSTOM: contracts -->
<!-- END CUSTOM: contracts -->
