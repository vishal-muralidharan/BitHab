Read AGENTS.md first and follow it. If AGENTS.md does not exist yet, run the project-bootstrap skill at .agents/skills/project-bootstrap/SKILL.md.

# BitHab

Personal habit and productivity tracker: dashboard calendar, goals, reminders, notes, lists, focus timers, analytics, themes.
Single-page React app on Firebase (Auth + Firestore) with one Netlify function for account deletion.

## Stack

- React 19, React Router 7, Vite 8 (rolldown), plain CSS with custom properties (no CSS framework, no TypeScript)
- Firebase client SDK 13 (Auth, Firestore); firebase-admin 14 in `netlify/functions/`
- Vitest 5 + React Testing Library + jsdom; Oxlint
- npm, Node 24+, deployed on Netlify (`dist/` is the publish dir)

## Directory map

- `src/pages/` route views (one file per route; `Lists`, `Reminders`, `Goals` are the big ones)
- `src/components/layout/` Layout, Header, BottomNav, MobileTopbar, legal layout and terms modal; `common/` shared UI (use `Modal` for every dialog); `dashboard/` the dashboard cards and calendar; `schedule/` the schedule, history and reminder parts; `settings/` the account dialogs; `focus/` the Deep Focus parts
- `src/context/` one provider per data domain (Auth, Theme, Activity, Goal, Note, Reminder, Schedule, List, Focus)
- `src/api/schedule.js` the transactions that extend ongoing schedules and take over old logs
- `src/api/user.js` data export, restore from an export (what it adds is decided in `src/utils/restore.js`), account deletion, terms acceptance
- `src/config/firebase.js` Firebase client init (generated, see Fragile areas)
- `src/hooks/` small hooks (`useNow`, `useOnSignOut`, `useAsyncAction`, `useSerializedDocField`, `useReadStatus`, `useDailyNoteDraft`, `useOpenedItem` for the item a search result opens, `useScrollToTop` for the start of an opened page)
- `src/utils/` pure helpers (dates, schedules, ids, document size, focus trap, error reporting)
- `src/assets/css/` stylesheets; tokens live in `style.css`, themes in `themes.css`
- `netlify/functions/delete-account.js` verifies the ID token, then recursive-deletes `users/{uid}` and the Auth user
- `config/generate-firebase-config.js` build script (writes the two Firebase config files, then runs `npx vite build`)
- `tests/` Vitest suites mirroring `src/` (`components`, `context`, `pages`), plus `setup.js` and `utils/test-utils.jsx`. `rules/` tests `firestore.rules` and has its own config
- `firestore.rules` owner-only access under `/users/{uid}/**`, everything else denied. It names the sub-collections that can be written and checks the type of each known root field, so a new one of either goes in there too
- `docs/data-inventory.md` every stored field; keep it in step with the data layer
- `.agents/` agent pipeline: skills, `project-profile.yaml`, handoff kit. `AGENTS.md` is generated from the profile

## Commands

| Task | Command |
|---|---|
| Install | `npm install` (CI uses `npm ci`) |
| Dev server | `npm run dev` (http://localhost:5173) |
| Lint | `npm run lint` |
| Test | `npm run test` (one file: `npx vitest run tests/context/GoalContext.test.jsx`) |
| Database rule tests | `npm run test:rules` (Firestore emulator; needs Java 21) |
| Check before commit | `npm run check` (lint, tests, rule checks) |
| Build | `npm run build` |
| Preview build | `npm run preview` |

CI (`.github/workflows/ci.yml`) runs install, lint, rule checks, tests with coverage thresholds, build, the database rule tests and a production dependency audit on every PR and on pushes to main.

## Conventions

- Data: everything lives under `users/{uid}`. Contexts read with `getDoc` plus `onSnapshot` and write with `setDoc(..., { merge: true })`.
- Never write `undefined` into Firestore. Every `onSnapshot` returns its unsubscribe from the `useEffect` cleanup.
- Providers clear their state on sign-out with `useOnSignOut`, not in an effect.
- Tests mock Firebase globally in `tests/setup.js`; render with `tests/utils/test-utils.jsx`. The default mock user is `test@bithab.local`.
- No `console.log`/`console.debug` in `src` (`console.error`/`warn` are fine). No `eval`, `innerHTML` or `dangerouslySetInnerHTML`. `target="_blank"` needs `rel="noopener noreferrer"`.
- Use CSS custom properties from `style.css`/`themes.css`, not raw colors. Components are PascalCase `.jsx`.
- Commits: `<type>(<scope>): <subject>`. Scopes are listed in `AGENTS.md`.
- Never use `sed` to edit files. Never read or print `.env` files; `.env.example` is the reference.
- Do not hand-edit files that begin with a `build-forge:generated` header (such as `AGENTS.md`). Edit `.agents/project-profile.yaml` and re-render.
- Use a PR and merge with a merge commit, never squash or rebase.

## Fragile areas

- `npm run build` rewrites the tracked files `src/config/firebase.js` and `config/firebase-config.js` from `FIREBASE_*` env vars (public web config is the fallback). Run `git status` after a build and do not commit unintended diffs.
- `src/context/ScheduleContext.jsx`, `src/context/NoteContext.jsx` and `src/pages/DeepFocus.jsx` carry the most logic. `src/pages/Dashboard.jsx` ties most contexts together.
- Notes live in the `notes` array of the user document. The `notes` and `generalNotes` sub-collections hold copies from older versions: they are read once per account, until `notesMigratedAt` is set, and never written. A day has one daily note. Logs work the same way, with `logsMigratedAt`.
- Firestore rules, the `users/{uid}` root fields and the focus session schema are protected data. Changing them also means `docs/data-inventory.md`, the export in `src/api/user.js` and the delete function.
- Merging does not publish `firestore.rules`. The owner runs `npx firebase-tools deploy --only firestore:rules --project <project id>`.
- Terms consent comes only from Firestore (`agreed_to_terms`, `terms_version`). No account skips it; the default `getDoc` mock in `tests/setup.js` answers with consent.
- Rules marked "enforced by test" in `AGENTS.md` are checked by `npm run check:rules` (CI runs it), not by `npm run test`. The others have no automatic check.
- `dist/`, `node_modules/` and `.agents/vendor/` are generated or vendored. Do not read or edit them.
