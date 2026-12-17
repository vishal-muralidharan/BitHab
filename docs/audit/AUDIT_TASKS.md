# BitHab Full Project Audit

| | |
|---|---|
| **Repository** | https://github.com/vishal-muralidharan/BitHab |
| **Audited commit** | `683ed6733747baff8cf2b386d5605b829fc8489c` (`683ed67`) on `main` |
| **Audit branch** | `audit/full-audit-2026-12-17` |
| **Date** | 2026-12-17 |
| **Scope** | All 241 tracked files. Read only: nothing outside `docs/audit/` was changed. Skipped: `node_modules/`, `dist/`, `.agents/vendor/` (untracked, generated or vendored), binary images, `package-lock.json` (examined through npm commands). See the Coverage Appendix for depth per folder. |

## 1. Executive Summary

BitHab is a small React 19 and Firebase single-page app with one Netlify function, and it builds, lints and passes all 128 tests cleanly. The main risks are in data and trust, not in the build. The Firebase project configuration, including a Google API key, is committed and used as a build fallback (SEC-001, filed P0 under the audit rules even though web keys are public by design). Account deletion is the weakest server path: it needs no recent sign-in, and it can delete the login while leaving the user data behind and still report success (SEC-002, DATA-001). Every user's data sits in one Firestore document with no size guard, which will eventually fail all writes (DATA-005), and seven providers each open their own listener on it (PERF-002). The public Privacy, Terms and DPDP pages still contain TODO and CONFIRM placeholders, and the repository has no LICENSE file although the README claims MIT (LEGAL-001, LEGAL-002). Accessibility is the largest inconsistency: the Dashboard and several pages rely on clickable divs, and dialogs lack focus handling (UX-002, INC-005). The Firestore rules, the Netlify function and the data export have no tests, and `main` has no branch protection (TEST-001, TEST-002, TEST-004, CI-004). There are 85 tasks: 1 P0, 15 P1, 54 P2, 15 P3.

## 2. Stats Table

**By severity**

| Severity | Count |
| --- | --- |
| P0 | 1 |
| P1 | 15 |
| P2 | 54 |
| P3 | 15 |
| **Total** | 85 |

**By type**

| Type | Count |
| --- | --- |
| Liability | 41 |
| Improvement | 25 |
| Inconsistency | 19 |

**Severity by type**

| Severity | Liability | Improvement | Inconsistency |
| --- | --- | --- | --- |
| P0 | 1 | 0 | 0 |
| P1 | 15 | 0 | 0 |
| P2 | 21 | 17 | 16 |
| P3 | 4 | 8 | 3 |

**By category**

| Category | Count |
| --- | --- |
| A Security | 7 |
| B Data integrity and privacy | 6 |
| C Bugs and logic | 10 |
| D Error handling | 6 |
| E Consistency | 9 |
| F Architecture and maintainability | 7 |
| G Performance | 6 |
| H Testing | 5 |
| I Dependencies | 3 |
| J CI/CD and release | 4 |
| K Configuration and environment | 2 |
| L Observability | 1 |
| M UX, accessibility and frontend | 11 |
| N Legal and compliance | 4 |
| O Documentation | 2 |
| P AI/LLM | 0 |
| Q Database and schema | 2 |
| R API and integrations | 0 |

**By effort**

| Effort | Count |
| --- | --- |
| S | 48 |
| M | 33 |
| L | 4 |

## 3. Top 10

1. **SEC-001** (P0, effort M): Remove the hardcoded Firebase web config from tracked source and read it from build env. A Google API key and the whole Firebase project config are committed and baked into the build fallback.
2. **DATA-001** (P1, effort M): Do not delete the Auth user (or report success) when the Firestore data deletion failed. Account deletion can remove the login while the user data survives and still reports success.
3. **LEGAL-002** (P1, effort M): Fill in the TODO/CONFIRM placeholders that are live in the public legal pages. Public Privacy, Terms and DPDP pages still show TODO/CONFIRM placeholders that users must accept.
4. **SEC-002** (P1, effort M): Require a recent sign-in and a non-revoked token before deleting an account. Account deletion needs no recent sign-in and does not check token revocation.
5. **DATA-005** (P1, effort M): Guard against the 1 MiB Firestore document limit on the single users/{uid} document. All user data lives in one document with a 1 MiB limit; unbounded arrays and maps will eventually make every write fail.
6. **BUG-001** (P1, effort M): Make the Notes page editor usable: keep text in local state, debounce saves, and stop trimming while typing. The notes editor writes to Firestore on every keystroke and trims trailing spaces.
7. **BUG-008** (P1, effort M): Apply the serialized-write pattern to the Goal, Reminder and Activity contexts to stop lost updates. Goals, reminders and activities lose updates when two changes are made quickly.
8. **TEST-002** (P1, effort L): Add Firestore security rules tests with the emulator. The Firestore rules, the only authorization layer, are never tested.
9. **UX-002** (P1, effort M): Make the Dashboard operable by keyboard and screen reader. The main Dashboard cannot be operated by keyboard or announced by screen readers.
10. **UX-001** (P1, effort S): Implement password reset ("Forgot your password?" is a dead link). The "Forgot your password?" link does nothing and no reset flow exists.

## 4. Quick Wins (P0 to P2, effort S)

| ID | Sev | Title |
| --- | --- | --- |
| SEC-003 | P1 | Add security response headers and a Content-Security-Policy in netlify.toml |
| DEP-001 | P1 | Fix the 11 npm audit vulnerabilities by updating firebase and firebase-admin |
| UX-001 | P1 | Implement password reset ("Forgot your password?" is a dead link) |
| LEGAL-001 | P1 | Add a LICENSE file (the README claims MIT) |
| SEC-006 | P2 | Remove the test@bithab.local consent bypass from production AuthContext |
| DATA-003 | P2 | Fix the data export: read themePreferences and include every stored field |
| DATA-004 | P2 | Make the export fail loudly when a sub-collection query fails |
| BUG-002 | P2 | Stop the Dashboard note auto-save effect from firing on every provider re-render |
| BUG-003 | P2 | Persist removal of completed tasks in Focus (Firestore merge keeps deleted map keys) |
| BUG-004 | P2 | Allow editing an expired reminder without forcing a future date |
| ERR-002 | P2 | Handle rejected promises in delete confirmations, Dashboard toggles and note saves |
| ERR-003 | P2 | Map Firebase Auth error codes to friendly messages on Login and Register |
| ERR-004 | P2 | Add an error boundary and a not-found route |
| ERR-005 | P2 | Show loading and error states in Analytics and Focus instead of an empty-looking page |
| ERR-006 | P2 | Fail clearly when the Firebase Admin credentials are missing or invalid |
| INC-002 | P2 | Use one unique-id helper instead of `Date.now()` ids |
| INC-003 | P2 | Use one localStorage key for theme preferences and clear it on account deletion |
| INC-004 | P2 | Define the terms version once and remove the duplicate acceptTerms implementation |
| INC-006 | P2 | Define the six CSS tokens that are used but never declared |
| INC-007 | P2 | Replace raw colors in JSX with design tokens |
| ARCH-001 | P2 | Create one shared date helper module and use it in the Dashboard |
| TEST-003 | P2 | Add test coverage reporting and a baseline threshold |
| CI-001 | P2 | Run the rule checker in CI and expose one `check` script |
| CI-002 | P2 | Pin the Node version in one place and use it in CI and Netlify |
| CI-003 | P2 | Add a dependency audit step to CI |
| CI-004 | P2 | Owner action: enable branch protection on main and require CI |
| CFG-001 | P2 | Use one service-account variable name and validate it at startup |
| CFG-002 | P2 | Add firebase.json and .firebaserc so the rules deployment is reproducible |
| UX-003 | P2 | Fix keyboard and label gaps in Focus, Goals and Activities |
| UX-004 | P2 | Make the header "More" menu work without a mouse hover |
| UX-007 | P2 | Label form inputs and announce form errors on Login, Register and Focus |
| UX-008 | P2 | Restore visible focus indicators and respect prefers-reduced-motion |
| LEGAL-003 | P2 | Re-prompt for consent when the terms version changes |
| LEGAL-004 | P2 | Align the privacy notice and DPDP page with what the app really does |
| DOC-001 | P2 | Correct the README (test counts, features, Node version, env vars) |
| DOC-002 | P2 | Bring docs/data-inventory.md in step with the data layer |

## 5. Project Overview

- **What it is:** a personal habit and productivity tracker: dashboard calendar, activities and goals, reminders, notes, lists, schedules, focus timers, analytics, six themes.
- **Stack:** React 19.2, react-router-dom 7, Vite 8 (rolldown), plain CSS with custom properties (13 files, 12,844 lines), no TypeScript. Firebase client SDK 13.4 (Auth, Firestore) and firebase-admin 14.5.1 in one Netlify function. Vitest 5.1 with React Testing Library and jsdom; Oxlint 1.95. npm; local run used Node v26.5.0.
- **Hosting and deploy:** Netlify serves `dist/`. `netlify.toml` runs `node config/generate-firebase-config.js`, which writes two tracked config files and then runs `vite build`. CI is one GitHub Actions workflow (install, lint, test, build).
- **Data model:** everything is under `users/{uid}`. One root document holds activities, goals, reminders, lists, schedules, logs, skipped dates, patterns, focus data, focus logs and theme preferences, plus consent fields. Sub-collections: `notes`, `generalNotes`, `logs`, `focusSessions`. Rules (`firestore.rules`) allow only the owner and deny everything else.
- **State:** eight context providers (Auth, Theme, Activity, Goal, Note, Reminder, Schedule, List). ListContext and ScheduleContext use refs and a serialized write chain; the others use render-time state with whole-array writes.
- **Server code:** one function, `netlify/functions/delete-account.js`, which verifies the ID token and recursively deletes the user data and the Auth user.
- **Agent tooling:** `.agents/` holds a pipeline (skills, project profile, handoff kit); `AGENTS.md` is generated from the profile.
- **Not applicable:** there are no LLM calls, so category P (AI/LLM) has no tasks. The API surface is one function, so category R (API) findings are filed under SEC, DATA and ERR for that function.

## 6. Health Check Results

| Check | Result |
|---|---|
| `npm ci` | OK. Warned that three packages run install scripts not covered by `allowScripts`: `@firebase/util`, `fsevents`, `protobufjs`. |
| `npm run lint` | Exit 0, 0 errors. |
| `npm run test` | 29 files, 128 tests, all pass, about 4.7 s. Prints "Not implemented: navigation to another Document" (TEST-005). |
| `npm run build` | Exit 0. Largest outputs: firebase-firestore 493.89 kB, react 256.86 kB, app 197.66 kB, CSS 190.34 kB. The build rewrote the two tracked config files with identical content. |
| Type check | Not applicable (plain JavaScript). |
| Coverage | Not configured; `@vitest/coverage-v8` is not installed and was not installed because that would edit `package.json` (TEST-003). |
| `npm audit` | 11 vulnerabilities (7 moderate, 4 high), fixable by updating firebase and firebase-admin (DEP-001). |
| `npm outdated` | 12 packages behind, one major (`@testing-library/jest-dom` 7 to 8) (DEP-002). |
| Rule checker | `run_rule_checks.py`: 6 passed, 0 failed, 16 rules have no automatic check; it is not run in CI (CI-001). |
| Extra lint pass | Only `no-array-index-key` hit (Analytics.jsx:163, DeepFocus.jsx:522,541, Dashboard.jsx:353), judged low value and not filed. `no-console` hits are `console.error`/`warn`, which the project allows. |
| Secret scan | One Firebase web config and API key committed in three tracked files and 8 historical commits (SEC-001). No `.env` committed, no private key or service-account JSON in history. Values are deliberately not reproduced here. |
| Branch protection | None on `main` (CI-004). |

## 7. All Tasks

Tasks are grouped by severity, then by category. Each task is written so it can be turned into a handoff spec: the **Fix** field lists the files to touch and numbered steps, and **Acceptance criteria** are runnable checks. Sizes follow the handoff kit (about 5 files or 8 steps); where a task says "one PR per file" it must be split into specs before execution.

## P0 (1 task)

#### P0: A Security

##### [SEC-001] Remove the hardcoded Firebase web config from tracked source and read it from build env
- **Type:** Liability
- **Category:** A Security
- **Severity:** P0
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - config/firebase-config.js:3 (Google API key literal, secret type: Firebase web API key; value withheld)
  - config/generate-firebase-config.js:11 (same key as a fallback literal, lines 10-17 hold the whole project config)
  - src/config/firebase.js:6 (same key, tracked file rewritten by every `npm run build`)
  - git history: a pickaxe search of all history for the Google API key prefix (git log --all --oneline -S<google-key-prefix>) returns 8 commits (one is a secret-scanner regex under .agents); 1 distinct key value (counted, not printed)
- **Problem:** A Google API key and the full Firebase project identifiers are committed in three tracked files and in git history. The build script falls back to these literals when FIREBASE_* env vars are missing, so a build with no config silently targets the production project, and every build rewrites tracked files. Firebase web API keys are public identifiers by design, so real exposure depends on key restrictions (see Open Questions); it is filed P0 because audit rule 4 requires it.
- **Impact:** The production project config cannot be rotated or separated per environment without a code change. Anyone can build against the production project from a fresh clone. A key without referrer/API restrictions can be abused for quota and spam.
- **Fix:** Files to touch: `src/config/firebase.js`, `config/generate-firebase-config.js` (delete), `config/firebase-config.js` (delete), `package.json`, `netlify.toml`, `.env.example`, `.github/workflows/ci.yml`. These must change together because the generator overwrites `src/config/firebase.js` on every build (7 files; they cannot be split safely). Steps: 1) Rewrite `src/config/firebase.js` to build the config from `import.meta.env.VITE_FIREBASE_API_KEY`, `..._AUTH_DOMAIN`, `..._PROJECT_ID`, `..._STORAGE_BUCKET`, `..._MESSAGING_SENDER_ID`, `..._APP_ID` and throw an Error naming every missing variable at module load. 2) Delete `config/generate-firebase-config.js` and `config/firebase-config.js`. 3) Set the `build` script in `package.json` to `vite build`. 4) Set the build command in `netlify.toml` to `npm run build`. 5) In `.env.example` replace the six client FIREBASE_* names with the VITE_FIREBASE_* names and mark the server-only variable(s) as server-only. 6) In `.github/workflows/ci.yml` give the Build step placeholder VITE_FIREBASE_* values (non-secret dummies). 7) OWNER ACTION, executor must not attempt: in Google Cloud console restrict the key to the site referrers and to the Identity Toolkit and Firestore APIs, then set the VITE_FIREBASE_* values in Netlify. Stop and report if step 7 is not done.
- **Acceptance criteria:**
  - `git grep -nE "AI[z]a[0-9A-Za-z_-]{30,}" -- src config netlify.toml package.json .github` prints nothing (the bracket keeps this very command from matching itself; the key itself is deliberately not written down anywhere)
  - `npm run build` exits 0 with the VITE_FIREBASE_* variables set and `git status --porcelain` is empty afterwards
  - Running `npx vite build` with the variables unset fails with a message that lists the missing names
  - Owner confirms the key restriction from step 7 is applied (recorded in the PR description)
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none


## P1 (15 tasks)

#### P1: A Security

##### [SEC-002] Require a recent sign-in and a non-revoked token before deleting an account
- **Type:** Liability
- **Category:** A Security
- **Severity:** P1
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/api/user.js:14-15 (comment says getIdToken(true) proves a recent sign-in; it only refreshes the token)
  - netlify/functions/delete-account.js:63-64 (`verifyIdToken(idToken)` with no checkRevoked and no auth_time check)
  - netlify/functions/delete-account.js:35-46 (no rate limit; any holder of a valid ID token can trigger irreversible deletion)
  - src/pages/Settings.jsx:52-78 (only a typed DELETE confirmation; no re-authentication)
- **Problem:** Account deletion is irreversible, but the server accepts any valid ID token regardless of when the user last signed in, and does not check for revoked sessions. A token stolen from an open session or an unlocked device can wipe an account.
- **Impact:** Irreversible loss of all user data and the Auth record from a single stolen or stale token.
- **Fix:** Files to touch: `netlify/functions/delete-account.js`, `src/api/user.js`, `src/pages/Settings.jsx`, `tests/functions/delete-account.test.js` (new, see TEST-001), `tests/pages/Settings.test.jsx`. Steps: 1) In the function call `admin.auth().verifyIdToken(idToken, true)`. 2) Reject with 401 and body `{ error: "reauth-required" }` when `Date.now()/1000 - decodedToken.auth_time > 300`. 3) In `src/api/user.js` add an AbortController timeout of 15 s to the fetch and throw an Error with `code = "reauth-required"` on that response. 4) In `Settings.jsx` on that code run `reauthenticateWithPopup` (Google) or prompt for the password and `reauthenticateWithCredential` (email), then retry once. 5) Add unit tests for: fresh token passes, 10-minute-old auth_time returns 401, revoked token returns 401.
- **Acceptance criteria:**
  - `npx vitest run tests/functions/delete-account.test.js` passes and covers fresh, stale auth_time and revoked cases
  - A stale session shows a re-authentication step in Settings and deletion succeeds after it (covered by `npx vitest run tests/pages/Settings.test.jsx`)
  - Fetch in `deleteUserAccount` aborts after 15 s with a user-visible error
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** DATA-001, TEST-001

##### [SEC-003] Add security response headers and a Content-Security-Policy in netlify.toml
- **Type:** Liability
- **Category:** A Security
- **Severity:** P1
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - netlify.toml:1-11 (no [[headers]] block at all)
  - index.html:9-11 (external stylesheets from cdnjs.cloudflare.com and fonts.googleapis.com that a CSP must allow)
  - public/_redirects:1 (duplicate of the redirect in netlify.toml:8-11)
- **Problem:** The deployed site sends no Content-Security-Policy, X-Frame-Options/frame-ancestors, X-Content-Type-Options, Referrer-Policy, Permissions-Policy or HSTS header. The app renders user-written notes and handles Firebase Auth sessions, so it should be framing-protected and have an XSS backstop.
- **Impact:** The app can be framed for clickjacking, and any future XSS runs with no CSP backstop and full access to the Firebase session in IndexedDB.
- **Fix:** Files to touch: `netlify.toml`, `tests/config/netlify-headers.test.js` (new). Steps: 1) Add `[[headers]] for = "/*"` with `X-Content-Type-Options = "nosniff"`, `Referrer-Policy = "strict-origin-when-cross-origin"`, `X-Frame-Options = "DENY"`, `Strict-Transport-Security = "max-age=31536000"`, `Permissions-Policy = "camera=(), microphone=(), geolocation=()"`. 2) Add a `Content-Security-Policy` of `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://fonts.googleapis.com; font-src 'self' https://cdnjs.cloudflare.com https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com; frame-src https://*.firebaseapp.com https://accounts.google.com; frame-ancestors 'none'`. 3) Remove `public/_redirects` (the toml redirect already covers it). 4) Write a vitest that parses `netlify.toml` and asserts each header is present. Tighten `style-src` after SEC-005 self-hosts the CDN assets.
- **Acceptance criteria:**
  - `npx vitest run tests/config/netlify-headers.test.js` passes
  - On a Netlify deploy preview `curl -sI <preview-url>` shows all six headers and the app can sign in with Google and Email
  - No CSP violation appears in the browser console on /login, /, /settings and /deep-focus
  - `npm run lint && npm run test` exits 0
- **Depends on:** none

#### P1: B Data integrity and privacy

##### [DATA-001] Do not delete the Auth user (or report success) when the Firestore data deletion failed
- **Type:** Liability
- **Category:** B Data integrity and privacy
- **Severity:** P1
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - netlify/functions/delete-account.js:74-88 (Firestore failure is caught and treated as non-fatal)
  - netlify/functions/delete-account.js:80-84 (when `recursiveDelete` is missing only the root document is deleted, leaving every sub-collection)
  - netlify/functions/delete-account.js:92-112 (Auth user is deleted and the response says all personal data was deleted)
  - src/pages/DPDP.jsx:164 and src/pages/Privacy.jsx:62 (promise that deleting the account permanently removes all records)
- **Problem:** If the Firestore deletion throws, the function still deletes the Auth user and answers 200 "Account and associated personal data deleted successfully". The data then remains with no owner who can sign in to retry. The fallback branch also leaves sub-collections behind.
- **Impact:** Personal data is retained after an erasure request and cannot be reached by the user again; the privacy and DPDP pages state the opposite. This is a compliance failure and cannot be repaired by the user.
- **Fix:** Files to touch: `netlify/functions/delete-account.js`, `tests/functions/delete-account.test.js`. Steps: 1) Call `firestore.recursiveDelete(userDocRef)` and let failure return 500 `{ error: "Could not erase your data. Your account was not deleted. Please try again." }` before touching Auth. 2) Delete the `else` fallback at lines 82-84 (firebase-admin 14 always has `recursiveDelete`). 3) Only after step 1 succeeds call `deleteUser`. 4) If `deleteUser` fails after data was erased, return 500 with a message saying data was erased and to retry. 5) Tests: Firestore rejects => 500 and `deleteUser` not called; both succeed => 200; Auth fails => 500 and data call happened.
- **Acceptance criteria:**
  - `npx vitest run tests/functions/delete-account.test.js` passes with the three cases above
  - The function returns 200 only when both deletions resolved
  - No code path deletes only the root document
  - `npm run lint && npm run test` exits 0
- **Depends on:** TEST-001

##### [DATA-002] Replace UTC date strings (`toISOString().split("T")[0]`) with a local-date helper everywhere a calendar day is meant
- **Type:** Liability
- **Category:** B Data integrity and privacy
- **Severity:** P1
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/pages/Analytics.jsx:43-45,60 (local-midnight Monday converted with toISOString, so every weekday bar is one day early for users east of UTC)
  - src/pages/Analytics.jsx:96-105 (streak uses UTC today/yesterday)
  - src/context/ReminderContext.jsx:20,95; src/pages/Reminders.jsx:13,69,88 (default date and "Tomorrow"/"Today" quick buttons)
  - src/context/NoteContext.jsx:15,308; src/pages/Notes.jsx:32 (daily note date)
  - src/pages/DeepFocus.jsx:126 (the `date` field stored on each focus session); src/pages/DPDP.jsx:19 (export file name)
  - src/context/ScheduleContext.jsx:16-21 (`formatLocalDateStr` already exists and is correct)
- **Problem:** About 14 call sites derive a calendar day from the UTC representation of a local time, while the schedule code uses local dates. For any user east of UTC the Analytics week chart is shifted by a day at every hour, the streak can break or inflate around midnight, and between local midnight and the UTC offset hour (for UTC+5:30, 00:00-05:30) "today" and "tomorrow" defaults, new daily notes and new focus sessions land on the previous date.
- **Impact:** Wrong days on the weekly chart and streak, daily notes and sessions filed on the wrong date, and reminders that default to a time in the past.
- **Fix:** Files to touch: `src/utils/date.js` (from ARCH-001), `src/pages/Analytics.jsx`, `src/pages/Reminders.jsx`, `src/context/ReminderContext.jsx`, `src/context/NoteContext.jsx`, `src/pages/DeepFocus.jsx` (split into two PRs if needed: Analytics+DeepFocus first, then Reminders+Notes). Steps: 1) Import `formatLocalDateStr` from the shared util. 2) Replace each `toISOString().split("T")[0]` listed in Evidence with `formatLocalDateStr(<date>)`. 3) Leave full timestamps (`src/api/user.js:88`, `DeepFocus.jsx:133-142`) as ISO. 4) Add tests that run under `TZ=Asia/Kolkata` and `TZ=America/Los_Angeles` with fake system time of 00:30 local and assert the date strings. Also allowed (named by the acceptance criteria): `tests/pages/Analytics.test.jsx`, `tests/pages/Reminders.test.jsx`.
- **Acceptance criteria:**
  - `git grep -n "toISOString().split" -- src` prints nothing
  - `TZ=Asia/Kolkata npx vitest run tests/pages/Analytics.test.jsx tests/pages/Reminders.test.jsx` passes with a 00:30 local fake clock
  - `TZ=America/Los_Angeles npx vitest run tests/pages/Analytics.test.jsx` passes with a 23:30 local fake clock
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** ARCH-001

##### [DATA-005] Guard against the 1 MiB Firestore document limit on the single users/{uid} document
- **Type:** Liability
- **Category:** B Data integrity and privacy
- **Severity:** P1
- **Effort:** M
- **Confidence:** Medium
- **Evidence:**
  - src/context/ScheduleContext.jsx:375-383 (whole schedules, logs, scheduleSkipped, schedulePatterns maps rewritten on every toggle)
  - src/context/ScheduleContext.jsx:99-112 (one pattern can create up to 731 dated entries)
  - src/context/ActivityContext.jsx:94-118 (focusLogs array grows without bound in the root document)
  - src/context/NoteContext.jsx:243-267 (every note body is also stored in a root `notes` array)
  - docs/data-inventory.md:11-19 (all domains share the root document)
- **Problem:** Activities, goals, reminders, lists, schedules, logs, skipped marks, patterns, legacy notes and focus logs all live in one document that Firestore caps at 1 MiB. Nothing measures or warns about its size, and logs and schedules grow forever. A heavy user will hit a permanent write failure.
- **Impact:** Once the cap is reached every write to any feature fails with a generic error and the data cannot be trimmed from the UI.
- **Fix:** Files to touch: `src/utils/docSize.js` (new), `src/context/ScheduleContext.jsx`, `src/context/NoteContext.jsx`, `src/context/ActivityContext.jsx`, `tests/utils/docSize.test.js` (new). Steps: 1) Add `estimateBytes(obj)` using `new Blob([JSON.stringify(obj)]).size`. 2) Before each root `setDoc` in the three contexts, if the estimate of the merged document exceeds 900000 throw `Error("Your data is almost at the storage limit...")`. 3) Surface the message through the error path from ERR-001. 4) Document the planned migration (see DB-001, DB-002) in a comment.
- **Acceptance criteria:**
  - `npx vitest run tests/utils/docSize.test.js` passes (below limit, at limit, above limit)
  - A context test shows a write of a 950000-byte payload is rejected before `setDoc` is called
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** ERR-001

#### P1: C Bugs and logic

##### [BUG-001] Make the Notes page editor usable: keep text in local state, debounce saves, and stop trimming while typing
- **Type:** Liability
- **Category:** C Bugs and logic
- **Severity:** P1
- **Effort:** M
- **Confidence:** Medium
- **Evidence:**
  - src/pages/Notes.jsx:40-43,197-202 (textarea is controlled by context state and calls updateNote on every keystroke)
  - src/context/NoteContext.jsx:247-257 (content and title are `.trim()`med before writing, so a trailing space is removed from what comes back)
  - src/context/NoteContext.jsx:261-267 (state is updated only after the awaited write; offline the promise does not resolve)
  - src/pages/Dashboard.jsx:116-117 (the dashboard note editor already uses a local draft, the correct pattern)
- **Problem:** Each keystroke starts an async save whose result (trimmed) becomes the textarea value. Typed trailing spaces are stripped, fast typing can be overwritten by an earlier save, and with no connection the write promise stays pending so the state never updates. Traced from the code; not reproduced against live Firestore.
- **Impact:** Typing in notes can drop spaces and characters or appear frozen on a slow or offline connection, which is the core note-taking flow.
- **Fix:** Files to touch: `src/pages/Notes.jsx`, `src/context/NoteContext.jsx`, `tests/pages/Notes.test.jsx`. Steps: 1) In `Notes.jsx` keep a per-note draft in local state and call `updateNote` after 800 ms of inactivity and on blur/unmount. 2) In `NoteContext.saveNotes` stop trimming content and titles; trim only when creating a note. 3) Apply the local state update before awaiting the write (optimistic) and roll back on error with a visible message. 4) Test with fake timers: type "hello world " and assert the textarea shows the trailing space and exactly one save is issued after the debounce.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/Notes.test.jsx` passes with the debounce and trailing-space tests
  - With `setDoc` mocked to never resolve, the textarea still reflects typed text
  - `git grep -n "trim()" -- src/context/NoteContext.jsx` shows no trim of `content` in `saveNotes`
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [BUG-008] Apply the serialized-write pattern to the Goal, Reminder and Activity contexts to stop lost updates
- **Type:** Liability
- **Category:** C Bugs and logic
- **Severity:** P1
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/context/GoalContext.jsx:94-105,107-115 (updates computed from the render-time `goals`, whole array written with setDoc)
  - src/context/ReminderContext.jsx:93-108,125-133
  - src/context/ActivityContext.jsx:120-128,131-141 and 76-91 (state updated only after the awaited write)
  - src/context/ListContext.jsx:101-136 and src/context/ScheduleContext.jsx:346-411 (the correct pattern: refs, optimistic apply, serialized write chain, rollback)
- **Problem:** Two quick actions (or two tabs) both start from the same stale array, and the later write replaces the earlier one. State is also set only after the network round trip, so toggles feel slow and do nothing offline.
- **Impact:** Silent loss of a goal, reminder or activity change made moments earlier.
- **Fix:** Files to touch: `src/context/GoalContext.jsx`, `src/context/ReminderContext.jsx`, `src/context/ActivityContext.jsx`, `tests/context/GoalContext.test.jsx`, `tests/context/ReminderContext.test.jsx`, `tests/context/ActivityContext.test.jsx`. Steps: 1) Use the shared hook from INC-001 in each context. 2) Make each mutation an updater over the latest ref value. 3) Add a test per context that fires two mutations in the same tick and asserts both survive in the last written payload.
- **Acceptance criteria:**
  - `npx vitest run tests/context/GoalContext.test.jsx tests/context/ReminderContext.test.jsx tests/context/ActivityContext.test.jsx` passes with the double-mutation tests
  - UI updates before the `setDoc` promise resolves (asserted with a never-resolving mock)
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** INC-001

#### P1: G Performance

##### [PERF-001] Write only the changed note, and stop rewriting every note and sub-collection document on each save
- **Type:** Liability
- **Category:** G Performance
- **Severity:** P1
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/context/NoteContext.jsx:247-257 (every note is rebuilt with `updatedAt: Date.now()`)
  - src/context/NoteContext.jsx:261-300 (one root write of the whole notes array, then a sequential `await setDoc` for each note into a sub-collection)
  - src/pages/Notes.jsx:40-43 (a save per keystroke)
- **Problem:** One keystroke in one note costs 1 + N writes (N = number of notes), serially, and resets the `updatedAt` of all notes. With 200 notes that is 201 writes for a single character.
- **Impact:** Firestore write quota and latency grow with the number of notes, and update times lose meaning.
- **Fix:** Files to touch: `src/context/NoteContext.jsx`, `tests/context/NoteContext.test.jsx`. Steps: 1) Compute the changed note by id and write only it (to its sub-collection document, see DB-001 for the single-store decision). 2) Do not touch `updatedAt` of other notes. 3) Test that updating one of 50 notes issues at most 2 `setDoc` calls.
- **Acceptance criteria:**
  - `npx vitest run tests/context/NoteContext.test.jsx` passes with the call-count test
  - Other notes keep their `updatedAt` after an edit (asserted)
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** BUG-001

#### P1: H Testing

##### [TEST-001] Add unit tests for the delete-account Netlify function
- **Type:** Liability
- **Category:** H Testing
- **Severity:** P1
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - netlify/functions/delete-account.js (the only server-side code, 105 lines, irreversible effect)
  - `git ls-files tests` lists no file that imports netlify/functions
  - tests/pages/Settings.test.jsx mocks the client call, so the server logic is never exercised
- **Problem:** The function that permanently deletes user data and the Auth account has no test: method check, token check, partial failure and success are all unverified.
- **Impact:** Regressions in the most destructive code path would ship unnoticed.
- **Fix:** Files to touch: `tests/functions/delete-account.test.js` (new). Steps: 1) `vi.mock("firebase-admin")` with controllable `verifyIdToken`, `recursiveDelete`, `deleteUser`. 2) Cases: non-POST gives 405; missing/invalid Bearer gives 401; valid token deletes data then user and returns 200; Firestore failure behaves as DATA-001 specifies; auth failure returns 500. 3) Do not change the function in this task.
- **Acceptance criteria:**
  - `npx vitest run tests/functions/delete-account.test.js` passes with at least 6 cases
  - `npm run lint && npm run test` exits 0
- **Depends on:** none

##### [TEST-002] Add Firestore security rules tests with the emulator
- **Type:** Liability
- **Category:** H Testing
- **Severity:** P1
- **Effort:** L
- **Confidence:** High
- **Evidence:**
  - firestore.rules:1-13 (the only authorization layer for all user data)
  - `git grep -n "rules-unit-testing\|initializeTestEnvironment" -- . ":!package-lock.json"` returns nothing
  - .agents/project-profile.yaml lists Firestore rules as protected data
- **Problem:** The rules are never executed by any test, so a change that opens data to other users or blocks the app passes CI.
- **Impact:** A silent cross-user data exposure is possible after any edit to the rules.
- **Fix:** Files to touch: `package.json`, `tests/rules/firestore.rules.test.js` (new), `.github/workflows/ci.yml`, `firebase.json` (see CFG-002). Steps: 1) Add dev dependency `@firebase/rules-unit-testing`. 2) Tests: owner read/write allowed on `users/{uid}` and sub-collections; other user denied; unauthenticated denied; any other path denied. 3) Add a script `test:rules` that uses `firebase emulators:exec` (needs `firebase-tools` as dev dependency, local only). 4) Add a CI step, kept separate from the unit tests so a missing Java runtime does not break `npm run test`.
- **Acceptance criteria:**
  - `npm run test:rules` passes locally with the emulator
  - The CI job for the rules tests is green
- **Depends on:** CFG-002

#### P1: I Dependencies

##### [DEP-001] Fix the 11 npm audit vulnerabilities by updating firebase and firebase-admin
- **Type:** Liability
- **Category:** I Dependencies
- **Severity:** P1
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - `npm audit` reports 11 vulnerabilities (7 moderate, 4 high) for @grpc/grpc-js, @firebase/firestore, @firebase/firestore-compat, firebase, glob, minimatch, semver, rimraf, gaxios, gcp-metadata, google-gax
  - `npm ls @grpc/grpc-js` shows 1.9.16 via firebase@13.4.0 > @firebase/firestore@4.20.0
  - `npm outdated` lists firebase 13.4.0 -> 13.5.1 and firebase-admin 14.5.1 -> 14.7.0
  - package.json:16-24 (declared ranges)
- **Problem:** Direct dependencies pull vulnerable transitive packages. The grpc-js copy used by the client SDK is below the fixed version.
- **Impact:** Exposure is low for a browser app (grpc-js is a Node transport) but the server function and the install tree carry the same advisories.
- **Fix:** Files to touch: `package.json`, `package-lock.json`. Steps: 1) `npm install firebase@13.5.1 firebase-admin@14.7.0`. 2) `npm audit` and, only if needed, `npm audit fix` (no `--force`). 3) Run the full test suite and build, then smoke test login and data load.
- **Acceptance criteria:**
  - `npm audit --audit-level=high` exits 0
  - `npm run lint && npm run test && npm run build` exits 0
  - `git status` after the build shows no changes to src/config/firebase.js or config/firebase-config.js
- **Depends on:** none

#### P1: M UX, accessibility and frontend

##### [UX-001] Implement password reset ("Forgot your password?" is a dead link)
- **Type:** Liability
- **Category:** M UX, accessibility and frontend
- **Severity:** P1
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/pages/Login.jsx:104 (`<a href="#">Forgot your password?</a>`)
  - `git grep -n "sendPasswordResetEmail" -- src` returns nothing
- **Problem:** Users who forget their password have no way back in; the link does nothing. (Google sign-in users are unaffected.)
- **Impact:** Permanent lockout of email/password users and support burden.
- **Fix:** Files to touch: `src/pages/Login.jsx`, `src/context/AuthContext.jsx`, `tests/pages/AuthPages.test.jsx`. Steps: 1) Add `resetPassword(email)` to AuthContext using `sendPasswordResetEmail`. 2) Replace the anchor with a button that reads the email field, calls it and shows a neutral confirmation ("If an account exists, an email was sent") to avoid account enumeration. 3) Tests for success and error. Do not send real emails from tests (the Firebase mock covers it).
- **Acceptance criteria:**
  - `npx vitest run tests/pages/AuthPages.test.jsx` passes
  - `git grep -n "href=\"#\"" -- src/pages/Login.jsx` prints nothing
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** ERR-003

##### [UX-002] Make the Dashboard operable by keyboard and screen reader
- **Type:** Liability
- **Category:** M UX, accessibility and frontend
- **Severity:** P1
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/pages/Dashboard.jsx:394-441 (calendar days are `div` with onClick, no role, tabIndex or key handler)
  - src/pages/Dashboard.jsx:693-712,725-744 (activity and goal pills), 764-784 and 899-912 (list items), 955-964 (reminders), 458-463 and 843-848 (clickable containers)
  - .agents/project-profile.yaml rule a11y-semantic-html
- **Problem:** The main page can only be used with a mouse or touch. Keyboard users cannot select a date, toggle an activity or open an item, and screen readers get no names or states.
- **Impact:** The core screen is inaccessible, and the project rule is violated.
- **Fix:** Files to touch: `src/pages/Dashboard.jsx` (or the components from ARCH-002 to ARCH-004), `src/assets/css/dashboard.css`, `tests/pages/Dashboard.test.jsx`. Steps: 1) Render calendar days as `<button type="button">` with `aria-label` (full date) and `aria-pressed` for the selected day. 2) Render pills and checkable rows as buttons or real checkboxes with labels. 3) Reset button default styles in CSS so the look is unchanged. 4) Tests: Tab reaches a day, Enter selects it.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/Dashboard.test.jsx` passes with keyboard tests
  - `grep -nE "<div[^>]*onClick" src/pages/Dashboard.jsx` prints nothing
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

#### P1: N Legal and compliance

##### [LEGAL-001] Add a LICENSE file (the README claims MIT)
- **Type:** Liability
- **Category:** N Legal and compliance
- **Severity:** P1
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - `git ls-files LICENSE LICENSE.md COPYING` returns nothing
  - README.md:145 says "Distributed under the MIT License"
  - package.json:3-4 (`"private": true`, version 0.0.0, and no `license` field)
- **Problem:** The repository states a license without providing the text, so the legal status of the code is undefined.
- **Impact:** No one (including the owner) can rely on the stated terms.
- **Fix:** OWNER DECISION on license and copyright holder first. Files to touch: `LICENSE` (new), `package.json` (`license` field), `README.md`. Steps: add the standard MIT text with the owner-supplied year and name, or change the README to "All rights reserved" if the repo is private.
- **Acceptance criteria:**
  - `test -f LICENSE` exits 0
  - `node -p "require('./package.json').license"` prints the chosen id
- **Depends on:** none

##### [LEGAL-002] Fill in the TODO/CONFIRM placeholders that are live in the public legal pages
- **Type:** Liability
- **Category:** N Legal and compliance
- **Severity:** P1
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/pages/Privacy.jsx:9,51,65,97,104,118-119 (contact, retention, transfer and grievance placeholders)
  - src/pages/Terms.jsx:9,91; src/pages/TermsAndConditions.jsx:9,16,46,49
  - src/pages/DPDP.jsx:246-270 (grievance officer details); src/pages/Settings.jsx:211-212 (support contact)
  - `git grep -nE "\[(TODO|CONFIRM)" -- src` (excluding Lists.jsx:7, lists.css:827 and Privacy.jsx:24, which are unrelated matches)
- **Problem:** Users must accept legal text that still contains visible placeholders for the operator identity, contact, retention, grievance officer and governing law.
- **Impact:** The consent the app collects is of doubtful validity, and the pages may fail legal requirements (DPDP).
- **Fix:** OWNER INPUT REQUIRED: operator legal name and address, contact email, grievance officer, retention periods and governing law. The executor must stop and report if these are not supplied; never invent legal facts. Files to touch: `src/pages/Privacy.jsx`, `Terms.jsx`, `TermsAndConditions.jsx`, `DPDP.jsx`, `Settings.jsx`, and a new `src/config/legal.js` constant (also used by INC-004). Bump `CURRENT_TERMS_VERSION` afterwards (see LEGAL-003).
- **Acceptance criteria:**
  - `git grep -nE "\[(TODO|CONFIRM)" -- src` prints nothing
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** INC-004


## P2 (54 tasks)

#### P2: A Security

##### [SEC-004] Tighten Firestore rules: allow-list sub-collections and validate the root user document
- **Type:** Liability
- **Category:** A Security
- **Severity:** P2
- **Effort:** M
- **Confidence:** Medium
- **Evidence:**
  - firestore.rules:19-21 (`match /{allChildren=**}` lets the owner write any sub-collection with any shape)
  - firestore.rules:15 (root document update has no field or type validation)
  - src/context/AuthContext.jsx:29-33 and src/api/user.js:134-138 (consent fields are written by the client, so the client can set agreed_to_terms itself)
- **Problem:** Rules enforce ownership only. A signed-in user (or a bug) can write arbitrary keys, wrong types, very large strings, and any sub-collection name under their own document. Consent fields are client-writable, so they are not evidence of consent beyond the user own assertion.
- **Impact:** Data-shape bugs and abuse cannot be stopped at the database layer; one bad write can corrupt the single root document that every context reads.
- **Fix:** Files to touch: `firestore.rules`, `tests/rules/firestore.rules.test.js` (from TEST-002). Steps: 1) Replace the recursive wildcard with explicit matches for `notes/{id}`, `generalNotes/{id}`, `logs/{id}`, `focusSessions/{id}`. 2) Add `isValidUserDoc()` checking that known keys have the right type (`activities`, `goals`, `reminders`, `lists`, `notes` are lists; `schedules`, `logs`, `scheduleSkipped`, `schedulePatterns` are maps; `agreed_to_terms` is bool; `terms_version` is string) and that string fields are under 10000 characters. 3) Keep `delete` on the root document denied. 4) Add rules tests for allowed owner write, foreign uid denied, unknown sub-collection denied, wrong type denied. Roll out in a staging Firebase project first.
- **Acceptance criteria:**
  - `npm run test:rules` (added by TEST-002) passes including the new cases
  - Writing to `users/{uid}/unknown/x` is denied by the emulator
  - Existing owner flows (create activity, log, note, focus session) still pass in the emulator suite
- **Depends on:** TEST-002

##### [SEC-005] Self-host Font Awesome and fonts instead of loading them from third-party CDNs without integrity checks
- **Type:** Liability
- **Category:** A Security
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - index.html:9 (Font Awesome 6.4.0 CSS from cdnjs.cloudflare.com, no integrity attribute)
  - index.html:10-11 (two Google Fonts requests; Inter is requested but unused: `grep -n Inter src/assets/css/*.css` finds only a comment)
  - src/pages/Privacy.jsx:44-56 and docs/data-inventory.md:25-28 (list only Firebase and Netlify as third parties)
- **Problem:** Three render-blocking third-party stylesheets load on every page with no Subresource Integrity, and each request sends the visitor IP to Cloudflare and Google. The privacy documents say no other third party is involved.
- **Impact:** A compromised or changed CDN asset runs styling (and font-file) content inside the app; the privacy statements are inaccurate for fonts; extra blocking requests slow first paint.
- **Fix:** Files to touch: `index.html`, `package.json`, `src/main.jsx`. Steps: 1) `npm install @fortawesome/fontawesome-free @fontsource/geist`. 2) Import `@fortawesome/fontawesome-free/css/all.min.css` and the needed `@fontsource/geist` weights (300-700) in `src/main.jsx`. 3) Delete the three `<link>` tags in `index.html`. 4) Remove the unused Inter request. 5) Update SEC-003 CSP to drop the CDN hosts.
- **Acceptance criteria:**
  - `git grep -n "cdnjs\|fonts.googleapis" -- index.html src` prints nothing
  - `npm run build` exits 0 and the built `dist/index.html` references no external stylesheet
  - Icons and the Geist font render on /login and / (checked by hand or with the browser pane)
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [SEC-006] Remove the test@bithab.local consent bypass from production AuthContext
- **Type:** Liability
- **Category:** A Security
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/context/AuthContext.jsx:70-72 (`user.email === "test@bithab.local" && !user.checkConsent` sets agreedToTerms true without reading Firestore)
  - tests/setup.js:51-54 (the global mock signs in as that address)
  - CLAUDE.md "Fragile areas" (documents the special case)
- **Problem:** Production code grants consent when the signed-in email equals a magic test address. Firebase email/password sign-up accepts any address without verification, so a real user can register as that address and skip the terms modal.
- **Impact:** The consent gate (a legal control) can be bypassed by anyone, and test-only logic ships in the bundle.
- **Fix:** Files to touch: `src/context/AuthContext.jsx`, `tests/setup.js`, `tests/components/TermsAgreementModal.test.jsx`. Steps: 1) Delete the test-address branch so every user hydrates from Firestore. 2) In `tests/setup.js` make the default `getDoc` mock return `agreed_to_terms: true` for the profile document so other suites are not blocked by the modal. 3) Keep an explicit consent test that overrides `getDoc` to return no consent. 4) Remove the matching line from CLAUDE.md fragile areas (CLAUDE.md is human-owned; flag it in the PR). Also allowed (named by the acceptance criteria): `tests/context/AuthContext.test.jsx`.
- **Acceptance criteria:**
  - `git grep -n "bithab.local" -- src` prints nothing
  - `npx vitest run tests/components/TermsAgreementModal.test.jsx tests/context/AuthContext.test.jsx` passes
  - Full suite still passes (`npm run test`)
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

#### P2: B Data integrity and privacy

##### [DATA-003] Fix the data export: read themePreferences and include every stored field
- **Type:** Inconsistency
- **Category:** B Data integrity and privacy
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/api/user.js:96-97 (reads `rootData.theme` and `rootData.isDarkMode`, but ThemeContext stores `themePreferences` at src/context/ThemeContext.jsx:298-302)
  - src/api/user.js:99-116 (no `focusLogs`, no `themePreferences`, no `lastUpdated`)
  - src/context/ActivityContext.jsx:109 (focusLogs array written to the root document)
- **Problem:** The export always reports the default theme and dark-mode false, whatever the user chose, and omits `focusLogs`. The DPDP page promises a complete JSON export.
- **Impact:** The data-access right is fulfilled with an incomplete and partly wrong file.
- **Fix:** Files to touch: `src/api/user.js`, `tests/api/user.test.js` (new; TEST-004 extends it later). Steps: 1) Read `rootData.themePreferences?.currentTheme` and `.isDarkMode`. 2) Add `focus_logs: rootData.focusLogs || []` and `last_updated`. 3) Add a test that feeds a root document containing every field in docs/data-inventory.md and asserts each appears in the payload.
- **Acceptance criteria:**
  - `npx vitest run tests/api/user.test.js` passes with a fixture holding a non-default theme
  - Every root field listed in `docs/data-inventory.md` section 1 appears in the export payload
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [DATA-004] Make the export fail loudly when a sub-collection query fails
- **Type:** Liability
- **Category:** B Data integrity and privacy
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/api/user.js:52-57,60-66,69-75,78-84 (four try/catch blocks that only console.warn)
  - src/pages/DPDP.jsx:28 (a file is downloaded and "successfully generated" is shown regardless)
- **Problem:** If any of the four sub-collection reads fails (rules, network, quota), the export silently omits that data and the user is told it succeeded.
- **Impact:** A user can believe they hold a full copy of their data (and then delete the account) while notes or sessions are missing.
- **Fix:** Files to touch: `src/api/user.js`, `src/pages/DPDP.jsx`, `tests/api/user.test.js`, `tests/pages/DPDP.test.jsx`. Steps: 1) Collect failed sub-collection names in an array. 2) Throw an Error `Could not read: notes, focus sessions` when any failed instead of returning a payload. 3) DPDP page already shows `errorMessage`; add a test for that path.
- **Acceptance criteria:**
  - `npx vitest run tests/api/user.test.js tests/pages/DPDP.test.jsx` passes with a rejecting `getDocs`
  - No file download is triggered when any sub-collection read fails
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** DATA-003

##### [DATA-006] Remove schedule, log, skipped and pattern entries when an activity or sub-activity is deleted
- **Type:** Liability
- **Category:** B Data integrity and privacy
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/context/ActivityContext.jsx:138-141,176-187 (delete only filters the activity list)
  - src/context/ScheduleContext.jsx:171-187 (progress iterates every dated entry, including ids that no longer exist)
  - src/pages/Activities.jsx:109-127 (delete confirmation calls only deleteActivity / deleteSubActivity)
- **Problem:** Deleting an activity leaves its id in `schedules`, `logs`, `scheduleSkipped` and `schedulePatterns` forever. Nothing reads them again, but they keep growing the single document (see DATA-005) and reappear if an id is ever reused.
- **Impact:** Dead data accumulates in the 1 MiB document and is included in exports.
- **Fix:** Files to touch: `src/context/ScheduleContext.jsx`, `src/context/ActivityContext.jsx`, `src/pages/Activities.jsx`, `tests/context/ScheduleContext.test.jsx`. Steps: 1) Add `purgeTargets(ids)` to ScheduleContext that removes the ids from all four maps in one `commitScheduleUpdate`. 2) In Activities.jsx call it after a successful delete with the activity id plus its sub-activity ids (sub-activity delete passes the sub id). 3) Test: delete an activity that is scheduled, logged, skipped and patterned and assert all four maps are empty for it.
- **Acceptance criteria:**
  - `npx vitest run tests/context/ScheduleContext.test.jsx` passes with the new purge case
  - After deleting an activity, `schedules`, `logs`, `scheduleSkipped` and `schedulePatterns` hold none of its ids
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

#### P2: C Bugs and logic

##### [BUG-002] Stop the Dashboard note auto-save effect from firing on every provider re-render
- **Type:** Liability
- **Category:** C Bugs and logic
- **Severity:** P2
- **Effort:** S
- **Confidence:** Medium
- **Evidence:**
  - src/pages/Dashboard.jsx:178-195 (cleanup that saves the draft depends on `[addNote, updateNote]`)
  - src/context/NoteContext.jsx:307-338 (addNote and updateNote are recreated on every NoteProvider render, so the dependency changes each time)
- **Problem:** The effect that is meant to save a pending note on unmount re-runs its cleanup whenever NoteProvider re-renders, saving the current draft while the user is still editing and risking duplicate daily notes when `existing` is not yet in state.
- **Impact:** Unexpected saves and possible duplicate notes while typing on the dashboard.
- **Fix:** Files to touch: `src/pages/Dashboard.jsx`, `tests/pages/Dashboard.test.jsx`. Steps: 1) Hold `addNote` and `updateNote` in refs updated in an effect. 2) Change the unmount effect to `useEffect(() => () => {...use refs...}, [])`. 3) Add a test that re-renders the provider while editing and asserts `setDoc` is not called until blur or unmount.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/Dashboard.test.jsx` passes with the new test
  - Unmounting while editing still saves the draft once
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [BUG-003] Persist removal of completed tasks in Focus (Firestore merge keeps deleted map keys)
- **Type:** Liability
- **Category:** C Bugs and logic
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/pages/Focus.jsx:119-126 (delete removes the key from the local map)
  - src/pages/Focus.jsx:71-86 (saves `focusData` with `setDoc(..., { merge: true })`, which merges nested maps and never removes keys)
  - src/pages/DeepFocus.jsx:340-342 (also writes inside `focusData` with merge)
- **Problem:** Deleting a task removes it from the local `completedTasks` map but the old key stays in Firestore. If a task with the same name is added later it appears already completed, and the stale key comes back on the next load.
- **Impact:** Wrong completion state for re-added tasks and a growing leftover map.
- **Fix:** Files to touch: `src/pages/Focus.jsx`, `src/pages/DeepFocus.jsx`, `tests/pages/Focus.test.jsx`. Steps: 1) Save with `setDoc(ref, { focusData: {...} }, { mergeFields: ["focusData"] })` so the whole field is replaced. 2) Include `targetDuration` (read in state) in Focus saves so it is not lost. 3) Test: add task, complete it, delete it, re-add it and assert the saved payload has no stale key.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/Focus.test.jsx` passes with the delete/re-add case
  - The saved `focusData` always contains `targetDuration` when one was set
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [BUG-004] Allow editing an expired reminder without forcing a future date
- **Type:** Liability
- **Category:** C Bugs and logic
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/pages/Reminders.jsx:152-157 (edit rejects any date-time not in the future)
  - src/pages/Reminders.jsx:57-64 (the list shows expired reminders and offers the Edit button for them)
- **Problem:** Fixing a typo in a reminder whose time has passed shows "Please select a future date and time" and cannot be saved unless the date is also moved.
- **Impact:** Users cannot edit or correct past reminders.
- **Fix:** Files to touch: `src/pages/Reminders.jsx`, `tests/pages/Reminders.test.jsx`. Steps: 1) In `handleSaveEdit` apply the future check only when date or time differs from the stored values. 2) Add a test that edits only the text of an expired reminder and saves.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/Reminders.test.jsx` passes with the expired-edit test
  - Changing the date of an expired reminder to another past date is still rejected
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [BUG-005] Record a running Deep Focus session when the user leaves the page, and surface save failures
- **Type:** Liability
- **Category:** C Bugs and logic
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/pages/DeepFocus.jsx:233-237 (unmount only clears the interval; the elapsed time is discarded)
  - src/pages/DeepFocus.jsx:144-146 (a failed addDoc is only logged)
  - src/pages/DeepFocus.jsx:292-296 and 415-424 (Exit link navigates away while a session may be running)
- **Problem:** Pressing the exit link, using browser back, or closing the tab during a running or paused session loses the time without a prompt. A failed save of a finished session is logged to the console only.
- **Impact:** Focus time is silently lost, which understates Analytics and breaks streaks.
- **Fix:** Files to touch: `src/pages/DeepFocus.jsx`, `tests/pages/DeepFocus.test.jsx`. Steps: 1) On unmount, if a session has elapsed time of at least 5 s, call `recordSession` once. 2) Add a `beforeunload` listener while the timer is running. 3) On a failed `recordSession` keep the session in state and show a retry banner with `role="alert"`. 4) Tests: unmount while running records a session; failed save shows the banner.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/DeepFocus.test.jsx` passes with the new cases
  - Navigating to /focus during a running session writes exactly one `focusSessions` document
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [BUG-007] Record the subject and task the user actually chose in Deep Focus sessions
- **Type:** Liability
- **Category:** C Bugs and logic
- **Severity:** P2
- **Effort:** M
- **Confidence:** Medium
- **Evidence:**
  - src/pages/DeepFocus.jsx:127-137 (subject is always `subjects[0]`; `goalId` is a task string, the first incomplete task)
  - src/pages/Focus.jsx:28,174-178 (`selectedSubject` is local state that is never saved or read by Deep Focus)
  - docs/data-inventory.md:19 (documents `subject` and `goalId` as session fields)
- **Problem:** The subject picker on the Focus page has no effect on recorded sessions: every session is attributed to the first subject, so the Analytics subject breakdown is wrong. `goalId` holds a task name, not a goal id.
- **Impact:** Subject analytics are misleading and the field name misdescribes the data.
- **Fix:** Files to touch: `src/pages/Focus.jsx`, `src/pages/DeepFocus.jsx`, `src/pages/Analytics.jsx`, `tests/pages/DeepFocus.test.jsx`. Steps: 1) Persist `focusData.selectedSubject` and `selectedTask` when chosen in Focus. 2) Read them in DeepFocus and write them as `subject` and `task`. 3) Keep `goalId` as is for old rows and have Analytics read `task`. 4) Update docs/data-inventory.md. Protected data: the focus session schema change needs owner approval before executing.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/DeepFocus.test.jsx` passes with a selected-subject case
  - Analytics subject breakdown groups by the chosen subject in a test fixture
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** ARCH-005

#### P2: D Error handling

##### [ERR-001] Show user-facing errors for failed saves in Goals and Activities using one shared async-action helper
- **Type:** Inconsistency
- **Category:** D Error handling
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/pages/Goals.jsx:33-41,61-70,79-87 (catch blocks only console.error, UI gives no feedback)
  - src/pages/Activities.jsx:45-53,61-71,78-86,94-107 (same pattern)
  - src/pages/Lists.jsx:73-79 and src/pages/ScheduleActivities.jsx:128-136,374-387 (the better pattern: runAction + role="alert" banner)
- **Problem:** Three pages solve "a save failed" three ways. Goals and Activities swallow the error after console.error, so the form stays filled and nothing tells the user the write failed.
- **Impact:** Users believe data was saved when it was not.
- **Fix:** Files to touch: `src/hooks/useAsyncAction.js` (new), `src/pages/Goals.jsx`, `src/pages/Activities.jsx`, `tests/pages/Goals.test.jsx`, `tests/pages/Activities.test.jsx`. Steps: 1) Create `useAsyncAction()` returning `{ run(fn, fallbackMessage), error, clearError }` (same behavior as Lists `runAction`). 2) Render a `role="alert"` banner with a dismiss button using the existing `lists-error-alert` style. 3) Replace the try/catch blocks in Goals and Activities with `run(...)`. 4) Tests: rejecting `setDoc` shows the message and keeps the input text.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/Goals.test.jsx tests/pages/Activities.test.jsx` passes with failure cases
  - `git grep -n "console.error(\"Failed to" -- src/pages/Goals.jsx src/pages/Activities.jsx` prints nothing
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [ERR-002] Handle rejected promises in delete confirmations, Dashboard toggles and note saves
- **Type:** Liability
- **Category:** D Error handling
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/pages/Goals.jsx:108-111,118-121; src/pages/Activities.jsx:112-115,122-125; src/pages/Reminders.jsx:172-175; src/pages/Notes.jsx:57-60 (`onConfirm` awaits the delete with no try/catch; the dialog stays open on failure)
  - src/pages/Dashboard.jsx:164-176,905,702,734 (note blur save, toggleGoal and toggleActivityLog results are never caught)
- **Problem:** A failed delete or toggle becomes an unhandled promise rejection: the confirmation dialog never closes and no message appears.
- **Impact:** Frozen dialogs and silent failures on a flaky network.
- **Fix:** Files to touch: `src/pages/Goals.jsx`, `src/pages/Activities.jsx`, `src/pages/Reminders.jsx`, `src/pages/Notes.jsx`, `src/pages/Dashboard.jsx`. Steps: 1) Use `useAsyncAction().run` (ERR-001) in each `onConfirm` and close the dialog in `finally`. 2) Wrap the Dashboard handlers listed in Evidence the same way and show the banner at the top of the main layout. 3) Tests: a rejecting delete closes the dialog and shows the alert.
- **Acceptance criteria:**
  - `npm run test` passes with at least one new failure-path test per page
  - A browser check with the network blocked shows an alert instead of a stuck dialog
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** ERR-001

##### [ERR-003] Map Firebase Auth error codes to friendly messages on Login and Register
- **Type:** Improvement
- **Category:** D Error handling
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/pages/Login.jsx:36,48 (`"Failed to log in: " + err.message`)
  - src/pages/Register.jsx:44,59 (same, including raw `Firebase: Error (auth/...)` text)
- **Problem:** Raw SDK messages such as "Firebase: Error (auth/invalid-credential)." are shown to users. They are unhelpful and expose provider internals.
- **Impact:** Poor sign-in experience and confusing support requests.
- **Fix:** Files to touch: `src/utils/authErrors.js` (new), `src/pages/Login.jsx`, `src/pages/Register.jsx`, `tests/pages/AuthPages.test.jsx`. Steps: 1) Add `friendlyAuthError(code)` for invalid-credential, user-not-found, wrong-password, email-already-in-use, weak-password, too-many-requests, popup-closed-by-user, network-request-failed with a generic default. 2) Use it in both pages and set `role="alert"` on the message. 3) Tests per code.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/AuthPages.test.jsx` passes
  - `git grep -n "err.message" -- src/pages/Login.jsx src/pages/Register.jsx` prints nothing
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [ERR-004] Add an error boundary and a not-found route
- **Type:** Liability
- **Category:** D Error handling
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/App.jsx:86-101 (inner Routes has no `*` route; an unknown path renders the layout with empty content)
  - `git grep -n "ErrorBoundary\|componentDidCatch" -- src` returns nothing
  - src/main.jsx:18-22 (no top-level boundary)
- **Problem:** Any render-time exception unmounts the whole tree and leaves a blank page, and mistyped URLs show an empty shell.
- **Impact:** White screen with no recovery path for users.
- **Fix:** Files to touch: `src/components/common/ErrorBoundary.jsx` (new), `src/pages/NotFound.jsx` (new), `src/App.jsx`, `tests/components/ErrorBoundary.test.jsx` (new). Steps: 1) Class component with a fallback card, a Reload button and `role="alert"`. 2) Wrap `<App />` content in it. 3) Add `<Route path="*" element={<NotFound />} />` inside the private routes and a public catch-all. 4) Tests for both.
- **Acceptance criteria:**
  - `npx vitest run tests/components/ErrorBoundary.test.jsx` passes
  - Visiting /does-not-exist shows the NotFound page (covered by a router test)
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [ERR-005] Show loading and error states in Analytics and Focus instead of an empty-looking page
- **Type:** Liability
- **Category:** D Error handling
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/pages/Analytics.jsx:15-36,191,219 (no loading state; a failed query shows "No data available")
  - src/pages/Focus.jsx:49-68 and src/pages/DeepFocus.jsx:95-119 (load failures only logged; fields stay empty)
- **Problem:** If the sessions query or focus-data read fails, the pages look empty, which is indistinguishable from "no data yet".
- **Impact:** Users may think their history was lost.
- **Fix:** Files to touch: `src/pages/Analytics.jsx`, `src/pages/Focus.jsx`, `src/pages/DeepFocus.jsx`, `tests/pages/Analytics.test.jsx`. Steps: 1) Add `status` state (`loading`/`ready`/`error`). 2) Render a "Loading..." row and an alert banner with a Retry button. 3) Tests for the error path. Also allowed (named by the acceptance criteria): `tests/pages/Focus.test.jsx`.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/Analytics.test.jsx tests/pages/Focus.test.jsx` passes with a rejecting `getDocs`/`getDoc`
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [ERR-006] Fail clearly when the Firebase Admin credentials are missing or invalid
- **Type:** Liability
- **Category:** D Error handling
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - netlify/functions/delete-account.js:13-28 (a parse error is logged and the code falls through to `admin.initializeApp()` with no credentials)
  - netlify/functions/delete-account.js:60-72 (any failure of init or verification returns 401, including a server misconfiguration)
  - netlify/functions/delete-account.js:11 (two accepted variable names)
- **Problem:** A broken FIREBASE_SERVICE_ACCOUNT value is reported to the user as "Unauthorized", and the function may run with default credentials.
- **Impact:** Misconfiguration is invisible and misleading; support cannot tell auth failures from deploy errors.
- **Fix:** Files to touch: `netlify/functions/delete-account.js`, `tests/functions/delete-account.test.js`. Steps: 1) Initialise admin outside the token try/catch and return 500 `{ error: "Server is not configured" }` when init throws. 2) Remove the unconditional fallback `admin.initializeApp()`. 3) Keep 401 only for token verification errors. 4) Tests for both outcomes.
- **Acceptance criteria:**
  - `npx vitest run tests/functions/delete-account.test.js` passes with an invalid-credentials case that expects 500
  - `npm run lint && npm run test` exits 0
- **Depends on:** TEST-001

#### P2: E Consistency

##### [INC-001] Extract the ListContext/ScheduleContext serialized-write pattern into one shared hook
- **Type:** Inconsistency
- **Category:** E Consistency
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/context/ListContext.jsx:43-136 and src/context/ScheduleContext.jsx:218-411 (refs, optimistic apply, write chain, rollback; written twice)
  - src/context/GoalContext.jsx, ReminderContext.jsx, ActivityContext.jsx, NoteContext.jsx (a second pattern: render-time state, await then set)
- **Problem:** Two incompatible state-and-persistence patterns coexist, and the safer one is copy-pasted instead of shared.
- **Impact:** Every new data domain must choose a pattern, and the unsafe one loses updates (see BUG-008).
- **Fix:** Files to touch: `src/hooks/useSerializedDocField.js` (new), `src/context/ListContext.jsx`, `tests/hooks/useSerializedDocField.test.jsx` (new). Steps: 1) Implement the hook with `{ value, mutate(updater), pending }`, an internal write chain, a sequence counter and rollback. 2) Port ListContext to it without changing its public API. 3) Unit-test ordering, rollback and ignoring snapshots while writes are pending. Also allowed (named by the acceptance criteria): `tests/context/ListContext.test.jsx`.
- **Acceptance criteria:**
  - `npx vitest run tests/hooks/useSerializedDocField.test.jsx tests/context/ListContext.test.jsx` passes
  - ListContext no longer declares `writeChainRef`, `mutationSeqRef` or `pendingWritesRef`
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [INC-002] Use one unique-id helper instead of `Date.now()` ids
- **Type:** Inconsistency
- **Category:** E Consistency
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/context/ActivityContext.jsx:122 (`activity-` + Date.now()), src/context/GoalContext.jsx:96, src/context/ReminderContext.jsx:99, src/context/NoteContext.jsx:310
  - src/context/ListContext.jsx:13-15 (`createUniqueId` with a random suffix)
  - src/context/ActivityContext.jsx:145, src/context/GoalContext.jsx:139, src/pages/Goals.jsx:92 (a third inline variant)
- **Problem:** Four contexts build ids from the millisecond clock only, so two creations in the same millisecond (double click, paste, two tabs) produce the same id. Three different id formats exist.
- **Impact:** Duplicate ids make edits and deletes act on both rows.
- **Fix:** Files to touch: `src/utils/id.js` (new), `src/context/ActivityContext.jsx`, `src/context/GoalContext.jsx`, `src/context/ReminderContext.jsx`, `src/context/NoteContext.jsx`, `src/context/ListContext.jsx`. Steps: 1) Add `createId(prefix)` using `crypto.randomUUID()` with a fallback. 2) Replace every inline generator. Keep the existing prefixes so old ids stay valid. 3) Test uniqueness over 10000 calls. Also allowed (named by the acceptance criteria): `tests/utils/id.test.js`.
- **Acceptance criteria:**
  - `git grep -n "Date.now()" -- src/context | grep -i "id:"` prints nothing
  - `npx vitest run tests/utils/id.test.js` passes
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [INC-003] Use one localStorage key for theme preferences and clear it on account deletion
- **Type:** Inconsistency
- **Category:** E Consistency
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/context/ThemeContext.jsx:153 (`bithab-theme-preferences`)
  - src/pages/Settings.jsx:62 (removes `bithab_theme_prefs`, which is never written)
  - docs/data-inventory.md:12,30 (documents `bithab_theme_prefs`)
- **Problem:** The deletion flow removes a key the app does not use, so the real theme cache survives account deletion, and the documentation names the wrong key.
- **Impact:** Local data is not cleared on erasure and the data inventory is wrong.
- **Fix:** Files to touch: `src/context/ThemeContext.jsx`, `src/pages/Settings.jsx`, `docs/data-inventory.md`, `tests/pages/Settings.test.jsx`. Steps: 1) Export `THEME_STORAGE_KEY` from ThemeContext and import it in Settings. 2) Fix the doc lines. 3) Test that the key is removed after a successful delete.
- **Acceptance criteria:**
  - `git grep -n "bithab_theme_prefs" -- src docs tests` prints nothing
  - `npx vitest run tests/pages/Settings.test.jsx` passes with the cleared-key assertion
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [INC-004] Define the terms version once and remove the duplicate acceptTerms implementation
- **Type:** Inconsistency
- **Category:** E Consistency
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/pages/Register.jsx:41,55; src/context/AuthContext.jsx:32,50; src/api/user.js:127; src/components/layout/TermsAgreementModal.jsx:23 (the literal 2026-10-24 appears five times)
  - src/api/user.js:127-141 vs src/context/AuthContext.jsx:50-60 (two implementations of the same write; the api one has no caller in src)
- **Problem:** The terms version is hard-coded in five places and the consent write exists twice. Changing the terms means editing every copy.
- **Impact:** A missed copy records the wrong version, and consent evidence becomes unreliable.
- **Fix:** Files to touch: `src/config/legal.js` (new), `src/pages/Register.jsx`, `src/context/AuthContext.jsx`, `src/components/layout/TermsAgreementModal.jsx`, `src/api/user.js`. Steps: 1) Export `CURRENT_TERMS_VERSION` from `src/config/legal.js`. 2) Use it in all places. 3) Delete `acceptTerms` from `src/api/user.js` and from the tests that mock it.
- **Acceptance criteria:**
  - `git grep -n "2026-10-24" -- src` shows only `src/config/legal.js`
  - `npm run test` passes
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [INC-005] Build one accessible Modal primitive and fix ConfirmModal, which promises a focus trap it does not have
- **Type:** Inconsistency
- **Category:** E Consistency
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/components/common/ConfirmModal.jsx:3-5,18,44-47 (comment claims a focus trap; `modalRef` is never used for focus)
  - src/components/common/ConfirmModal.jsx:42 (fixed `aria-labelledby` id)
  - src/components/layout/TermsAgreementModal.jsx:32 (role=dialog without trap or initial focus)
  - src/pages/Reminders.jsx:250,371,492; src/pages/Goals.jsx:300,363; src/pages/Activities.jsx:260-310; src/pages/Notes.jsx:211; src/pages/Dashboard.jsx:971 (hand-rolled `.modal` markup without role, aria-modal, Escape or focus handling; the id `confirmation-modal` repeats)
- **Problem:** There are at least four modal implementations. Only some set role/aria-modal, only some close on Escape, and none trap focus or restore it, though ConfirmModal says it does.
- **Impact:** Keyboard and screen-reader users can tab out behind the dialog and cannot rely on Escape.
- **Fix:** Files to touch: `src/components/common/Modal.jsx` (new), `src/components/common/ConfirmModal.jsx`, `tests/components/Modal.test.jsx` (new), `tests/components/ConfirmModal.test.jsx` (new). Steps: 1) Modal renders role=dialog, aria-modal, `useId` for labelledby, traps Tab/Shift+Tab, focuses the first control on open, restores focus on close, closes on Escape and backdrop click. 2) Rebuild ConfirmModal on Modal. 3) Tests for trap, Escape and focus restore.
- **Acceptance criteria:**
  - `npx vitest run tests/components/Modal.test.jsx tests/components/ConfirmModal.test.jsx` passes
  - ConfirmModal no longer contains an unused `modalRef`
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [INC-006] Define the six CSS tokens that are used but never declared
- **Type:** Inconsistency
- **Category:** E Consistency
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/assets/css/dashboard.css:819,1475 and src/assets/css/management.css:167 (`--text-muted`)
  - src/assets/css/notes.css:342,362,402 (`--text-tertiary`)
  - src/assets/css/dashboard.css:2376 (`--primary-color-rgb` inside `rgba()`, which makes the whole declaration invalid)
  - src/assets/css/management.css:285,333 and src/assets/css/style.css:639 (`--accent-hover`); management.css:820 (`--primary-hover`); custom-dialogs.css:128 (`--bg-tertiary`)
- **Problem:** Six custom properties are referenced without a definition or fallback, so those declarations resolve to nothing (invalid at computed time) and hover and muted text styles do not apply.
- **Impact:** Visible styling gaps and inconsistent hover states across themes.
- **Fix:** Files to touch: `src/assets/css/style.css`, `src/assets/css/themes.css`. Steps: 1) Define each token next to `--text-secondary` and `--accent-primary` in `style.css` using existing theme tokens (for example `--text-muted: var(--text-secondary)`). 2) Define `--primary-color-rgb` where `--accent-primary-rgb` is set (ThemeContext sets the latter at src/context/ThemeContext.jsx:275) or replace the usage with `--accent-primary-rgb`.
- **Acceptance criteria:**
  - Running the used-vs-defined token check from the audit (`grep -ohE "var\(--[a-z-]+" src/assets/css/*.css`, compared with the declared names) reports none of the six names
  - `npm run build` exits 0
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [INC-007] Replace raw colors in JSX with design tokens
- **Type:** Inconsistency
- **Category:** E Consistency
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/pages/Reminders.jsx:265-267,386-388 (#ef4444 and rgba(239,68,68,...))
  - src/pages/DeepFocus.jsx:559-579 (#000000, #ffffff, #28a745 in the completion dialog)
  - src/pages/Goals.jsx:321 (#ef4444); src/App.jsx:46-47 (fallbacks #ffffff, #666666); src/pages/Dashboard.jsx:1064
  - .agents/project-profile.yaml rule `zero-hex-colors` ("Zero hardcoded hex colors outside design tokens")
- **Problem:** Inline styles carry hard-coded colors that ignore the six themes and the dark/light switch, against the project rule.
- **Impact:** Unreadable or off-brand UI in some themes, and the rule is violated.
- **Fix:** Files to touch: `src/pages/Reminders.jsx`, `src/pages/DeepFocus.jsx`, `src/pages/Goals.jsx`, `src/App.jsx`, `src/assets/css/management.css`. Steps: 1) Move each inline style to a class using `var(--error-color)`, `var(--success-color)`, `var(--surface-color)`, `var(--text-primary)`. 2) Remove the fallback hex values. 3) Check all six themes by hand.
- **Acceptance criteria:**
  - `git grep -nE "#[0-9a-fA-F]{3,8}" -- src/pages src/App.jsx src/components` prints nothing
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [INC-009] Keep one source for the six theme palettes
- **Type:** Inconsistency
- **Category:** E Consistency
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/context/ThemeContext.jsx:6-145 (six palettes with dark and light hex values in JS)
  - src/assets/css/themes.css:223-300 and following (73 hex values in `.{theme}-preview` rules that repeat the same colors)
  - src/pages/Themes.jsx:24-40 (preview markup that depends on those classes)
- **Problem:** Every palette is maintained twice: once in JS and once as preview CSS. They can drift, and adding a theme means editing three files.
- **Impact:** Theme previews can show colors the theme does not use.
- **Fix:** Files to touch: `src/pages/Themes.jsx`, `src/assets/css/themes.css`, `tests/pages/Themes.test.jsx`. Steps: 1) Render the preview with inline CSS variables from `themes[themeKey].darkMode/lightMode`. 2) Delete the `.{theme}-preview` rules. 3) Test that each card exposes the theme primary color.
- **Acceptance criteria:**
  - `grep -c "preview" src/assets/css/themes.css` falls to the generic preview classes only
  - `npx vitest run tests/pages/Themes.test.jsx` passes
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

#### P2: F Architecture and maintainability

##### [ARCH-001] Create one shared date helper module and use it in the Dashboard
- **Type:** Improvement
- **Category:** F Architecture and maintainability
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/context/ScheduleContext.jsx:16-21 (`formatLocalDateStr`) is imported by only one page
  - src/pages/Dashboard.jsx:27,242,378,392,407,432 (the same `${y}-${m}-${d}` string is hand-built six times)
  - src/pages/Dashboard.jsx:216-264 (ordinal day formatting copied twice)
  - src/pages/Reminders.jsx:30-55 and src/pages/Dashboard.jsx:266-290 (near-identical reminder time formatting)
- **Problem:** Date helpers are scattered and duplicated, which is why UTC-based variants crept in (DATA-002).
- **Impact:** Each copy is a place where a date bug can hide.
- **Fix:** Files to touch: `src/utils/date.js` (new), `src/context/ScheduleContext.jsx`, `src/pages/Dashboard.jsx`, `src/pages/Reminders.jsx`, `tests/utils/date.test.js` (new). Steps: 1) Move `formatLocalDateStr`, `parseLocalDateStr` and add `formatOrdinalDay`, `formatReminderWhen`. 2) Re-export `formatLocalDateStr` from ScheduleContext for existing imports. 3) Replace the duplicated code. 4) Unit tests including month-end and leap day.
- **Acceptance criteria:**
  - `npx vitest run tests/utils/date.test.js` passes
  - `git grep -n "padStart(2, '0')" -- src/pages/Dashboard.jsx` prints nothing
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [ARCH-002] Split Dashboard.jsx step 1: extract the calendar and the year/month picker
- **Type:** Improvement
- **Category:** F Architecture and maintainability
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/pages/Dashboard.jsx:17-1093 (one component of about 1,075 lines)
  - src/pages/Dashboard.jsx:367-481 (renderCalendar is 115 lines) and 970-1090 (picker modal)
  - .agents/project-profile.yaml: Dashboard.jsx is named as one of the most coupled files; CLAUDE.md "Fragile areas"
- **Problem:** Calendar rendering, picker state, note autosave, four cards and responsive measurement all live in one function, so any change risks the rest.
- **Impact:** High regression risk and slow review for any dashboard change.
- **Fix:** Files to touch: `src/components/dashboard/Calendar.jsx` (new), `src/components/dashboard/YearMonthPicker.jsx` (new), `src/pages/Dashboard.jsx`, `tests/pages/Dashboard.test.jsx`. Steps: 1) Move calendar cells and dot logic into `Calendar` with props `{ date, selectedDateStr, activities, schedules, logs, skipped, onSelect, onPrev, onNext, onOpenPicker }`. 2) Move the picker into its own component using the Modal from INC-005. 3) Keep all DOM ids and class names unchanged so existing tests pass. Pure move, no behavior change.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/Dashboard.test.jsx` passes unchanged
  - `wc -l src/pages/Dashboard.jsx` shows fewer than 800 lines
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** ARCH-001, INC-005

##### [ARCH-003] Split Dashboard.jsx step 2: extract the notes card and its autosave hook
- **Type:** Improvement
- **Category:** F Architecture and maintainability
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/pages/Dashboard.jsx:113-195 and 793-838 (draft state, refs, blur save, unmount save, textarea)
- **Problem:** Draft handling and the save-on-leave refs are intertwined with page state, which is where BUG-002 came from.
- **Impact:** The riskiest logic on the page cannot be tested or changed in isolation.
- **Fix:** Files to touch: `src/components/dashboard/NotesCard.jsx` (new), `src/hooks/useDailyNoteDraft.js` (new), `src/pages/Dashboard.jsx`, `tests/hooks/useDailyNoteDraft.test.jsx` (new). Steps: 1) Move the hook logic with the BUG-002 fix applied. 2) Move the markup. 3) Test blur save, date switch save and unmount save. Also allowed (named by the acceptance criteria): `tests/pages/Dashboard.test.jsx`.
- **Acceptance criteria:**
  - `npx vitest run tests/hooks/useDailyNoteDraft.test.jsx tests/pages/Dashboard.test.jsx` passes
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** BUG-002, ARCH-002

##### [ARCH-004] Split Dashboard.jsx step 3: extract the Activities, Goals and Reminders cards
- **Type:** Improvement
- **Category:** F Architecture and maintainability
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/pages/Dashboard.jsx:483-596 (card list math and overflow measurement)
  - src/pages/Dashboard.jsx:598-968 (card markup)
- **Problem:** The remaining cards and the overflow-measurement effect still make the page file over 400 lines.
- **Impact:** The page file stays hard to review and keeps coupling unrelated cards.
- **Fix:** Files to touch: `src/components/dashboard/ActivitiesCard.jsx`, `GoalsCard.jsx`, `RemindersCard.jsx` (new), `src/pages/Dashboard.jsx`. Steps: 1) Move each card with its own expanded state and overflow ref. 2) Move `isElementOverflowing` to `src/utils/dom.js`. Pure move, no behavior change. Also allowed (named by the acceptance criteria): `tests/pages/Dashboard.test.jsx`.
- **Acceptance criteria:**
  - `wc -l src/pages/Dashboard.jsx` shows fewer than 300 lines
  - `npx vitest run tests/pages/Dashboard.test.jsx` passes unchanged
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** ARCH-003, UX-002

##### [ARCH-005] Share focus data loading and saving through one FocusContext
- **Type:** Improvement
- **Category:** F Architecture and maintainability
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/pages/Focus.jsx:48-86 and src/pages/DeepFocus.jsx:94-119 (the same getDoc + parse code twice)
  - src/pages/Analytics.jsx:15-36 (a third page with direct Firestore calls)
  - src/pages/Focus.jsx:75-82 and src/pages/DeepFocus.jsx:340-342 (two different write shapes into `focusData`)
- **Problem:** Pages talk to Firestore directly with duplicated parsing, unlike every other domain, which has a context. The two writers disagree on shape (see BUG-003).
- **Impact:** Fixes must be applied twice and the two pages can overwrite each other.
- **Fix:** Files to touch: `src/context/FocusContext.jsx` (new), `src/App.jsx`, `src/pages/Focus.jsx`, `src/pages/DeepFocus.jsx`, `tests/context/FocusContext.test.jsx` (new). Steps: 1) Provide `{ subjects, tasks, completedTasks, targetDuration, selected, save* }` using the INC-001 hook. 2) Replace page-level getDoc/setDoc. 3) Keep the session write in the context (`recordSession`). Protected data: do not change field names. Also allowed (named by the acceptance criteria): `tests/pages/Focus.test.jsx`, `tests/pages/DeepFocus.test.jsx`.
- **Acceptance criteria:**
  - `git grep -n "firebase/firestore" -- src/pages/Focus.jsx src/pages/DeepFocus.jsx` prints nothing
  - `npx vitest run tests/context/FocusContext.test.jsx tests/pages/Focus.test.jsx tests/pages/DeepFocus.test.jsx` passes
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** INC-001, BUG-003

#### P2: G Performance

##### [PERF-002] Subscribe to the users/{uid} document once and share it across contexts
- **Type:** Improvement
- **Category:** G Performance
- **Severity:** P2
- **Effort:** L
- **Confidence:** High
- **Evidence:**
  - src/context/ActivityContext.jsx:51, GoalContext.jsx:59, ReminderContext.jsx:58, ListContext.jsx:83, ScheduleContext.jsx:309, NoteContext.jsx:214, ThemeContext.jsx:240 (seven `onSnapshot` listeners on the same document)
  - the same files each also call `getDoc` on mount (an extra read each)
- **Problem:** Seven providers open seven listeners and seven initial reads on one document, and each change to the document triggers seven handlers with JSON.stringify comparisons.
- **Impact:** Roughly 7x read cost and wasted CPU, growing with document size (DATA-005).
- **Fix:** Split into two PRs. PR 1: `src/context/UserDocContext.jsx` (new) holds the single snapshot and exposes `data`, `loading`, `error`; port ThemeContext, AuthContext profile read and ActivityContext to read from it. PR 2: port Goal, Reminder, List, Schedule, Note. Keep each context public API and the `useOnSignOut` reset. Protected data: no change to document structure.
- **Acceptance criteria:**
  - Only one `onSnapshot(` call on `users/{uid}` remains in src (`git grep -n "onSnapshot(" -- src` shows one match for the user document)
  - `npm run test` passes; a test asserts a single `onSnapshot` registration for a mounted app tree
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** INC-001, BUG-008

##### [PERF-003] Load only the needed focus sessions in Analytics instead of the whole history
- **Type:** Improvement
- **Category:** G Performance
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/pages/Analytics.jsx:20-24 (query with a redundant `userId` filter and no limit or date range)
  - src/pages/Analytics.jsx:57-121 (all sessions are held in state and filtered in the render body)
- **Problem:** Every visit downloads every focus session ever recorded. The `userId == uid` filter is redundant inside the user sub-collection.
- **Impact:** Read cost and load time grow forever with usage.
- **Fix:** Files to touch: `src/pages/Analytics.jsx` (or `src/context/FocusContext.jsx` after ARCH-005), `tests/pages/Analytics.test.jsx`. Steps: 1) Query `where("date", ">=", firstDayOfLastMonth)` ordered by date. 2) Compute the streak from a second small query of the latest 90 days, or store a `streak` counter. 3) Remove the `userId` clause. 4) Memoize the aggregates with `useMemo`.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/Analytics.test.jsx` passes and asserts `where` is called with a date bound
  - No `where("userId"` remains in `src/pages/Analytics.jsx`
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** DATA-002

##### [PERF-004] Shrink and deduplicate the logo and favicon images
- **Type:** Improvement
- **Category:** G Performance
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - public/assets/images/logo.png (437659 bytes, used as favicon at index.html:5-6)
  - public/assets/images/logo-transparent-light.png (156199 bytes) and logo-transparent-dark.png (153182 bytes)
  - src/components/layout/Header.jsx:28-29, MobileTopbar.jsx:17-18, PublicLegalLayout.jsx:19-20, Login.jsx:57-58, Register.jsx:68-69, Analytics.jsx:136-137 (both logo variants are rendered and one is hidden by CSS, so both download)
- **Problem:** About 310 KB of logo PNGs load on every page, twice per layout (Header and MobileTopbar both render them), plus a 437 KB favicon.
- **Impact:** Slow first load on mobile networks.
- **Fix:** Files to touch: `public/assets/images/*` (owner supplies SVG or optimized sources), `src/components/common/Logo.jsx` (new), `src/components/layout/Header.jsx`, `MobileTopbar.jsx`, `PublicLegalLayout.jsx`, `index.html`. Steps: 1) Convert logos to SVG or WebP under 20 KB each and a 32 px favicon. 2) Add a `Logo` component using one `<img>` and CSS variables for theme. 3) Replace the six duplicated blocks. 4) Add `width`/`height`.
- **Acceptance criteria:**
  - Total bytes of `public/assets/images/logo*` are under 60000 (`wc -c`)
  - Network panel on / shows one logo request per theme mode
  - `npm run test` passes
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [PERF-005] Lazy-load routes and per-page CSS
- **Type:** Improvement
- **Category:** G Performance
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/App.jsx:5-23 (every page component, 18 imports, plus the terms modal, is imported eagerly)
  - src/main.jsx:3-15 (13 stylesheets, 12,844 lines, imported globally; `npm run build` reports a 190 kB CSS file and a 197 kB app chunk)
- **Problem:** Every user downloads the code and CSS for Deep Focus, Lists, Schedule and legal pages before seeing the login or dashboard.
- **Impact:** Slower startup than necessary; no benefit from route caching.
- **Fix:** Files to touch: `src/App.jsx`, `src/main.jsx`, page files that own their CSS (`src/pages/DeepFocus.jsx`, `src/pages/Focus.jsx`, `src/pages/Lists.jsx`, `src/pages/ScheduleActivities.jsx`). Steps: 1) Convert page imports to `React.lazy` with a `Suspense` fallback spinner. 2) Move page-specific CSS imports into the page files. 3) Compare `npm run build` output sizes before and after.
- **Acceptance criteria:**
  - `npm run build` shows the main chunk under 120 kB and separate chunks for DeepFocus, Lists and ScheduleActivities
  - `npm run test` passes
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** ERR-004

#### P2: H Testing

##### [TEST-003] Add test coverage reporting and a baseline threshold
- **Type:** Improvement
- **Category:** H Testing
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - package.json:7-14 (no coverage script)
  - vite.config.js:22-27 (test block has no coverage options)
  - `npm ls @vitest/coverage-v8` shows it is not installed
- **Problem:** There is no measure of what the 128 tests actually cover, so nothing prevents coverage from falling.
- **Impact:** Untested files (for example src/api/user.js and all hooks) are invisible.
- **Fix:** Files to touch: `package.json`, `vite.config.js`, `.github/workflows/ci.yml`. Steps: 1) Add dev dependency `@vitest/coverage-v8` at the same version as vitest. 2) Add `"test:coverage": "vitest run --coverage"` and configure `coverage: { provider: "v8", include: ["src/**"], reporter: ["text-summary", "lcov"] }`. 3) Run it once and set thresholds slightly below the measured values. 4) Run it in CI.
- **Acceptance criteria:**
  - `npm run test:coverage` exits 0 and prints a summary
  - Lowering coverage below the threshold makes the command fail
- **Depends on:** none

##### [TEST-004] Add tests for src/api/user.js (data export, deletion call, terms)
- **Type:** Liability
- **Category:** H Testing
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/api/user.js:1-141 (export builder, deletion fetch, acceptTerms)
  - `git grep -ln "api/user" -- tests` shows only mocks, never the real module
- **Problem:** The data export is the GDPR/DPDP access mechanism and it is untested. It already contains a bug (DATA-003) that a test would have caught.
- **Impact:** Compliance-critical code can break without any failing test.
- **Fix:** Files to touch: `tests/api/user.test.js` (new). Steps: 1) Use the global Firebase mock to supply a root document and sub-collection snapshots. 2) Assert the export contains every field listed in `docs/data-inventory.md`. 3) Assert a failing sub-collection read rejects (after DATA-004). 4) Assert `deleteAccount` sends the Bearer token and surfaces server errors.
- **Acceptance criteria:**
  - `npx vitest run tests/api/user.test.js` passes
  - `npm run lint && npm run test` exits 0
- **Depends on:** DATA-003, DATA-004

#### P2: J CI/CD and release

##### [CI-001] Run the rule checker in CI and expose one `check` script
- **Type:** Improvement
- **Category:** J CI/CD and release
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - .github/workflows/ci.yml:27-40 (install, lint, test, build only)
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` passes 6 of 6 locally and is not called from package.json or CI
  - .agents/project-profile.yaml marks web-no-console, web-target-blank-rel, web-no-raw-eval, web-no-inner-html, web-no-committed-env, a11y-img-has-alt and oxlint-zero-errors as enforced by test
  - package.json:7-14 has no `check` script
- **Problem:** Rules declared as enforced are only enforced when somebody runs the script by hand.
- **Impact:** Violations can merge, and the declared guarantees are untrue.
- **Fix:** Files to touch: `package.json`, `.github/workflows/ci.yml`. Steps: 1) Add `"check:rules": "python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py"` and `"check": "npm run lint && npm run test && npm run check:rules"`. 2) Add a CI step `npm run check:rules` after lint (python3 is present on ubuntu runners).
- **Acceptance criteria:**
  - `npm run check` exits 0 locally
  - The CI run shows the rule check step green
- **Depends on:** none

##### [CI-002] Pin the Node version in one place and use it in CI and Netlify
- **Type:** Improvement
- **Category:** J CI/CD and release
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - .github/workflows/ci.yml:21-24 (`node-version: lts/*`)
  - README.md (says Node 20 or later); `git ls-files .nvmrc .node-version` is empty; package.json has no `engines` field
  - netlify.toml has no `NODE_VERSION` environment entry
- **Problem:** CI tracks a moving LTS while the docs say 20. Local runs used Node 26 for this audit. The three can drift apart, and a build can pass in one place and fail in another.
- **Impact:** Hard-to-reproduce build differences.
- **Fix:** Files to touch: `.nvmrc` (new), `package.json`, `.github/workflows/ci.yml`, `netlify.toml`, `README.md`. Steps: 1) `.nvmrc` containing `22`. 2) `"engines": { "node": ">=22" }`. 3) CI `node-version-file: .nvmrc`. 4) `[build.environment] NODE_VERSION = "22"` in netlify.toml. 5) Fix the README line.
- **Acceptance criteria:**
  - `cat .nvmrc` prints 22 and CI uses it
  - `npm ci && npm run build` exits 0 on Node 22
- **Depends on:** none

##### [CI-003] Add a dependency audit step to CI
- **Type:** Improvement
- **Category:** J CI/CD and release
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - .github/workflows/ci.yml (no audit step)
  - .github/dependabot.yml (version updates only; no security gate)
- **Problem:** Known-vulnerable dependencies can merge without any signal.
- **Impact:** Advisories surface only when somebody runs `npm audit` by hand (11 are open today).
- **Fix:** Files to touch: `.github/workflows/ci.yml`. Steps: add `npm audit --omit=dev --audit-level=high` as a separate job with `continue-on-error: false` after DEP-001 lands.
- **Acceptance criteria:**
  - The `audit` job in `.github/workflows/ci.yml` is green on main (`npm audit --omit=dev --audit-level=high` exits 0)
  - A temporary vulnerable pin in a test branch turns the job red (verify once, then discard)
- **Depends on:** DEP-001

##### [CI-004] Owner action: enable branch protection on main and require CI
- **Type:** Liability
- **Category:** J CI/CD and release
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - `gh api repos/vishal-muralidharan/BitHab/branches/main/protection` returns 404 "Branch not protected"
  - CLAUDE.md: "Use a PR and merge with a merge commit" (a convention only; nothing enforces it)
- **Problem:** Anyone with write access can push to main directly, skip CI, or force-push.
- **Impact:** The workflow depends on discipline instead of controls.
- **Fix:** OWNER ACTION (settings, not code). In GitHub > Settings > Branches: require a pull request, require the `build` check from ci.yml to pass, disallow force pushes and deletions, and allow only merge commits. No repo files change.
- **Acceptance criteria:**
  - `gh api repos/vishal-muralidharan/BitHab/branches/main/protection` returns 200
  - A direct push to main from a test clone is rejected
- **Depends on:** none

#### P2: K Configuration and environment

##### [CFG-001] Use one service-account variable name and validate it at startup
- **Type:** Improvement
- **Category:** K Configuration and environment
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - netlify/functions/delete-account.js:11 (reads FIREBASE_SERVICE_ACCOUNT_KEY or FIREBASE_SERVICE_ACCOUNT)
  - README.md:58-59 and .env.example:9-10 both list the two names
- **Problem:** Two names for one secret invite a mismatch between local and deployed environments.
- **Impact:** Deletion silently fails if the wrong one is set.
- **Fix:** Files to touch: `netlify/functions/delete-account.js`, `README.md`, `.env.example`. Steps: 1) Keep `FIREBASE_SERVICE_ACCOUNT` only, with one release of fallback and a `console.warn` for the old name. 2) Validate JSON and the three required keys (`project_id`, `client_email`, `private_key`) and fail as ERR-006 specifies. 3) Update the docs. Also allowed (named by the acceptance criteria): `tests/functions/delete-account.test.js`.
- **Acceptance criteria:**
  - `git grep -n "FIREBASE_SERVICE_ACCOUNT_KEY" -- . ":!package-lock.json"` shows only the fallback line
  - `npx vitest run tests/functions/delete-account.test.js` passes
  - `npm run lint && npm run test` exits 0
- **Depends on:** ERR-006

##### [CFG-002] Add firebase.json and .firebaserc so the rules deployment is reproducible
- **Type:** Improvement
- **Category:** K Configuration and environment
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - `git ls-files firebase.json .firebaserc firestore.indexes.json` returns nothing
  - firestore.rules exists at the repo root with no deploy configuration
  - README.md has no section on deploying rules
- **Problem:** Nothing in the repo says how or whether firestore.rules reaches the live project, so the live rules cannot be verified against the file.
- **Impact:** Rules drift is undetectable.
- **Fix:** Files to touch: `firebase.json` (new), `.firebaserc` (new, project alias supplied by the owner), `README.md`. Steps: 1) `firebase.json` with `{"firestore":{"rules":"firestore.rules"}}` and an emulator block for TEST-002. 2) Document `firebase deploy --only firestore:rules`, run by the owner, not by CI or the agent. Do not deploy as part of this task.
- **Acceptance criteria:**
  - `node -e "JSON.parse(require('fs').readFileSync('firebase.json','utf8'))"` exits 0
  - README documents the deploy and verification steps
- **Depends on:** none

#### P2: L Observability

##### [OBS-001] Add client error reporting and structured function logs
- **Type:** Improvement
- **Category:** L Observability
- **Severity:** P2
- **Effort:** M
- **Confidence:** Medium
- **Evidence:**
  - `git grep -n "Sentry\|reportError\|window.onerror" -- src netlify` returns nothing
  - src/context/*.jsx and src/pages/*.jsx (47 `console.error` calls are the only record of failures)
  - netlify/functions/delete-account.js:85,94 (uid is logged in clear text; see SEC-007)
- **Problem:** Failures happen in the user browser and vanish. There is no error rate, no signal when Firestore writes fail, and no trace for deletion problems.
- **Impact:** Production issues are found only through user reports.
- **Fix:** Files to touch: `src/utils/reportError.js` (new), `src/main.jsx`, `src/components/common/ErrorBoundary.jsx`, `netlify/functions/delete-account.js`. Steps: 1) A `reportError(err, context)` wrapper that is a no-op by default and can later send to a provider chosen by the owner. 2) Register `window.onerror` and `unhandledrejection` handlers. 3) Call it from ErrorBoundary and `useAsyncAction`. 4) Log function events as JSON with a hashed uid. The provider choice is an owner decision (see Open Questions); do not add a paid service in this task.
- **Acceptance criteria:**
  - `npm run test` passes with a test that an unhandled rejection calls the reporter
  - `git grep -n "console.log" -- netlify` prints nothing
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** ERR-004

#### P2: M UX, accessibility and frontend

##### [UX-003] Fix keyboard and label gaps in Focus, Goals and Activities
- **Type:** Liability
- **Category:** M UX, accessibility and frontend
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/pages/Focus.jsx:166,230 (`role="button" tabIndex` spans with no key handler); 174-178 (subject item is a clickable div); 243 (unlabeled checkboxes)
  - src/pages/Goals.jsx:138-144 (caret span with onClick); 319-324 (icon-only delete button without an aria-label)
  - src/pages/Activities.jsx:172 (clickable div toggle)
- **Problem:** Same class of problem as the Dashboard, on three more screens.
- **Impact:** Parts of Focus, Goals and Activities cannot be used by keyboard.
- **Fix:** Files to touch: `src/pages/Focus.jsx`, `src/pages/Goals.jsx`, `src/pages/Activities.jsx`, `tests/pages/Focus.test.jsx`, `tests/pages/Goals.test.jsx`, `tests/pages/Activities.test.jsx`. Steps: convert each element to a `button`, add `aria-label`/`aria-expanded` where the label is a glyph, add `<label>` or `aria-label` to the checkboxes, and cover each with one keyboard test.
- **Acceptance criteria:**
  - `npm run test` passes with the new tests
  - `grep -nE "role=\"button\"" src/pages/Focus.jsx` prints nothing
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [UX-004] Make the header "More" menu work without a mouse hover
- **Type:** Liability
- **Category:** M UX, accessibility and frontend
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/assets/css/dashboard.css:216 (`.more-dropdown` is shown by `:hover` only)
  - src/components/layout/Header.jsx:40-42 (the trigger is a button with only an aria-label: no aria-expanded or aria-haspopup, and the menu is a CSS-hover sibling)
- **Problem:** On touch devices and keyboards the secondary navigation (Notes, Lists, Themes and others) can be unreachable.
- **Impact:** Features hidden from keyboard and some touch users.
- **Fix:** Files to touch: `src/components/layout/Header.jsx`, `src/assets/css/dashboard.css`, `tests/components/Header.test.jsx`. Steps: 1) Add `aria-expanded` and `aria-haspopup` to the existing button and drive the menu from state. 2) Open and close on click, Escape and outside click. 3) Keep hover as an enhancement only.
- **Acceptance criteria:**
  - `npx vitest run tests/components/Header.test.jsx` passes with open/close by keyboard
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [UX-005] Migrate Reminders, Goals, Activities and Notes dialogs to the shared Modal
- **Type:** Inconsistency
- **Category:** M UX, accessibility and frontend
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/pages/Reminders.jsx:250,371,492; src/pages/Goals.jsx:300,363; src/pages/Activities.jsx:260-310; src/pages/Notes.jsx:211
  - Repeated `id="confirmation-modal"` across pages
- **Problem:** After INC-005 the old hand-rolled dialogs still exist and keep the accessibility defects.
- **Impact:** Inconsistent keyboard behavior.
- **Fix:** Files to touch (two pages per PR): `src/pages/Reminders.jsx`, `src/pages/Goals.jsx`, `src/pages/Activities.jsx`, `src/pages/Notes.jsx`, and `tests/pages/Reminders.test.jsx`, `tests/pages/Goals.test.jsx`, `tests/pages/Activities.test.jsx`, `tests/pages/Notes.test.jsx` for the same pages. Steps: replace each hand-rolled `.modal` with `<Modal>` or `<ConfirmModal>`, remove the duplicated ids and the inline overlay styles, keep text and labels so existing tests still pass.
- **Acceptance criteria:**
  - `git grep -n "className=\"modal\"" -- src/pages` prints nothing for the migrated pages
  - `npm run test` passes
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** INC-005

##### [UX-007] Label form inputs and announce form errors on Login, Register and Focus
- **Type:** Liability
- **Category:** M UX, accessibility and frontend
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/pages/Login.jsx:83-98 and src/pages/Register.jsx:93-116 (placeholders only, no labels; error div without role="alert")
  - src/pages/Focus.jsx:157,221 (inputs with no label)
  - src/components/layout/Header.jsx:27, MobileTopbar.jsx:16, PublicLegalLayout.jsx:18 and src/pages/Analytics.jsx:135 render the logo as an `<h1>`, so a page such as Goals (Goals.jsx:241 has its own h1) has two or three h1 elements
  - Glyph-only buttons (play, pause, stop, reset) in src/pages/DeepFocus.jsx lack aria-hidden on the glyph or an aria-label
- **Problem:** Screen readers announce unnamed fields, miss errors, and see multiple top-level headings.
- **Impact:** Forms are hard to use with assistive technology.
- **Fix:** Files to touch: `src/pages/Login.jsx`, `src/pages/Register.jsx`, `src/pages/Focus.jsx`, `src/pages/DeepFocus.jsx`, `src/components/layout/Header.jsx`, `MobileTopbar.jsx`, `PublicLegalLayout.jsx`, `src/pages/Analytics.jsx`. Steps: add visible or visually-hidden `<label htmlFor>`; add `role="alert"` to error containers; render the logo as a `div` in Header, MobileTopbar, PublicLegalLayout and Analytics so each page has one h1 (keep it on Login and Register); add `aria-label` to glyph buttons.
- **Acceptance criteria:**
  - `npx vitest run` passes with `getByLabelText` queries in the auth tests
  - `git grep -n "<h1" -- src/components/layout` prints nothing
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [UX-008] Restore visible focus indicators and respect prefers-reduced-motion
- **Type:** Liability
- **Category:** M UX, accessibility and frontend
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - `grep -c "outline: none" src/assets/css/*.css` totals 27 rules, against 23 `:focus-visible` rules
  - `grep -rn "prefers-reduced-motion" src/assets/css` returns nothing, although animations and transitions are used throughout (pulses, transitions, spinner)
- **Problem:** Keyboard focus is invisible on several controls, and motion cannot be turned off.
- **Impact:** Accessibility failures (WCAG 2.4.7 and 2.3.3).
- **Fix:** Files to touch: `src/assets/css/style.css` plus the css files where outline is removed. Steps: 1) Add a global `:focus-visible { outline: 2px solid var(--accent-primary); outline-offset: 2px; }`. 2) For each `outline: none`, pair it with a `:focus-visible` style. 3) Add `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; } }`.
- **Acceptance criteria:**
  - `grep -rn "prefers-reduced-motion" src/assets/css` prints at least one match
  - Tabbing through /, /goals and /focus shows a visible ring on every control
  - `npm run build` exits 0
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** INC-006

##### [UX-011] Reminders never alert: implement notifications or remove the claim
- **Type:** Inconsistency
- **Category:** M UX, accessibility and frontend
- **Severity:** P2
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - `git grep -n "Notification\|setTimeout\|setInterval" -- src/pages/Reminders.jsx src/context/ReminderContext.jsx` returns nothing
  - README.md:11 ("notify you of scheduled events with custom dates, recurring intervals")
  - src/pages/Privacy.jsx:35,70-72 and src/pages/DPDP.jsx:98-101 (describe reminders as scheduled and evaluated client-side, with recurrence frequencies)
  - `git grep -n -i "repeat\|recurr" -- src/pages/Reminders.jsx src/context/ReminderContext.jsx` returns nothing: reminders hold only text, date and time
- **Problem:** A reminder app that never reminds. The product text promises behavior the code does not implement.
- **Impact:** Core feature gap and misleading documentation.
- **Fix:** Decision needed first (see Open Questions). Option A, in-app: files `src/hooks/useReminderAlerts.js` (new), `src/App.jsx`, `src/context/ReminderContext.jsx`: use `useNow`, show a toast and optionally a Web Notification (after permission) when `date+time` passes, mark as `notifiedAt` per occurrence. Option B: remove the claims from README and legal pages. This task is Option A only if the owner approves; otherwise execute DOC-001 only. Also allowed (named by the acceptance criteria): `tests/hooks/useReminderAlerts.test.jsx`.
- **Acceptance criteria:**
  - `npx vitest run tests/hooks/useReminderAlerts.test.jsx` passes with fake timers
  - README no longer promises features that do not exist
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** ARCH-001

#### P2: N Legal and compliance

##### [LEGAL-003] Re-prompt for consent when the terms version changes
- **Type:** Liability
- **Category:** N Legal and compliance
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/components/layout/TermsAgreementModal.jsx:14 (shows only when the boolean `agreedToTerms` is false)
  - src/context/AuthContext.jsx:50-60 (stores `termsVersion` but nothing compares it)
- **Problem:** After the placeholder text is filled in (LEGAL-002) existing users will still be recorded as having accepted the old text.
- **Impact:** Consent records do not match the text actually in force.
- **Fix:** Files to touch: `src/components/layout/TermsAgreementModal.jsx`, `src/context/AuthContext.jsx`, `tests/components/TermsAgreementModal.test.jsx`. Steps: show the modal when `termsVersion !== CURRENT_TERMS_VERSION`; keep the test user behavior unchanged (SEC-006 handles the bypass).
- **Acceptance criteria:**
  - `npx vitest run tests/components/TermsAgreementModal.test.jsx` passes with a stale-version case
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** INC-004

##### [LEGAL-004] Align the privacy notice and DPDP page with what the app really does
- **Type:** Inconsistency
- **Category:** N Legal and compliance
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/pages/DPDP.jsx:121 and src/pages/Privacy.jsx:22 (claim Pomodoro, Short Break and Long Break modes; `git grep -in "pomodoro" -- src/pages/DeepFocus.jsx src/pages/Focus.jsx` returns nothing)
  - index.html:9-11 (Font Awesome from cdnjs and Google Fonts are third-party processors of visitor IP; the notices name only Firebase and Netlify)
  - src/pages/Privacy.jsx and src/pages/DPDP.jsx (promise that deletion removes all data; see DATA-001 and DATA-006)
- **Problem:** The notices describe features that do not exist and omit real third-party requests.
- **Impact:** Misleading disclosure under privacy law.
- **Fix:** Files to touch: `src/pages/DPDP.jsx`, `src/pages/Privacy.jsx`. Steps: remove the Pomodoro claim, list any remaining third-party hosts (none after SEC-005), and word the deletion promise to match DATA-001 behavior. Wording changes need owner review.
- **Acceptance criteria:**
  - `git grep -in "pomodoro" -- src/pages` prints nothing
  - `npm run test` passes
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** SEC-005, DATA-001

#### P2: O Documentation

##### [DOC-001] Correct the README (test counts, features, Node version, env vars)
- **Type:** Inconsistency
- **Category:** O Documentation
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - README.md:86 says 28 test files and 87 test cases; `npm run test` reports 29 files and 128 tests
  - README.md:11-12 claims reminder notifications, recurring intervals and markdown notes with search and tagging (UX-011; `git grep -n -i "search\|tag" -- src/pages/Notes.jsx` finds neither)
  - README.md:32 says Node 20 or later; CI uses lts/*; the audit ran on Node 26
  - README.md:58-59 names both FIREBASE_SERVICE_ACCOUNT and FIREBASE_SERVICE_ACCOUNT_KEY
- **Problem:** The README states things that are false or stale.
- **Impact:** Contributors and users are misled.
- **Fix:** Files to touch: `README.md`. Use the `project-readme` skill; remove numbers that rot (test counts) instead of updating them.
- **Acceptance criteria:**
  - `grep -n "87 test\|28 test" README.md` prints nothing
  - `npm run lint` exits 0
- **Depends on:** CI-002

##### [DOC-002] Bring docs/data-inventory.md in step with the data layer
- **Type:** Inconsistency
- **Category:** O Documentation
- **Severity:** P2
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - docs/data-inventory.md (log sub-docs documented as `activityIds, completed, updatedAt`; code writes `loggedSubActivityIds, lastUpdated` at src/context/ScheduleContext.jsx:389-392)
  - Missing fields: `scheduleSkipped`, `schedulePatterns`, `focusLogs`, `themePreferences`, `lastUpdatedBy`, `focusData`
  - docs/data-inventory.md:12,30 (wrong localStorage key; see INC-003)
  - CLAUDE.md: "docs/data-inventory.md ... keep it in step with the data layer"
- **Problem:** The inventory is the compliance record of what is stored, and it is incomplete and partly wrong.
- **Impact:** Export, deletion and privacy statements built on it are unreliable.
- **Fix:** Files to touch: `docs/data-inventory.md` only (documentation, no schema change). Step: regenerate from a `git grep -n "setDoc\|updateDoc\|addDoc" -- src` pass; list each field, type, writer file, and whether the export and deletion cover it.
- **Acceptance criteria:**
  - Every field written by `git grep -n "setDoc\|updateDoc\|addDoc" -- src` appears in the document
- **Depends on:** INC-003

#### P2: Q Database and schema

##### [DB-001] Store notes in one place (they are written to a root array and two sub-collections)
- **Type:** Inconsistency
- **Category:** Q Database and schema
- **Severity:** P2
- **Effort:** L
- **Confidence:** High
- **Evidence:**
  - src/context/NoteContext.jsx:101-151 (reads root `notes`, `notes` sub-collection and `generalNotes` on every mount)
  - src/context/NoteContext.jsx:181-200 (rewrites every note when sub-collection notes outnumber root notes)
  - src/context/NoteContext.jsx:261-300 (writes both stores)
  - Mixed shapes `note`/`content` and `favorite`/`isFavorite` handled in code; legacy root fields `dailyNotes`/`notes` read in Dashboard and Note contexts
- **Problem:** The same data lives in two or three places with different shapes and a conflict heuristic ("more wins"). This amplifies writes (PERF-001), inflates the single root document (DATA-005) and risks data loss.
- **Impact:** Silent note loss or resurrection after a sync race.
- **Fix:** PROTECTED DATA: needs owner approval before executing, and a backup/export first. Files to touch: `src/context/NoteContext.jsx`, `src/api/user.js`, `netlify/functions/delete-account.js` (no change expected), `docs/data-inventory.md`, tests. Steps: 1) Decide that sub-collection `notes` is canonical. 2) Add a one-time, idempotent client migration that moves root-array and legacy notes into it and sets `notesMigratedAt`. 3) Remove the root-array write after one release. 4) Update export and the inventory. Also allowed (named by the acceptance criteria): `tests/context/NoteContext.test.jsx`.
- **Acceptance criteria:**
  - `npx vitest run tests/context/NoteContext.test.jsx` passes with migration cases (empty, root only, sub-collection only, both)
  - No write to the root `notes` field remains after the final PR
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** PERF-001, DATA-005


## P3 (15 tasks)

#### P3: A Security

##### [SEC-007] Stop logging the user uid with console.log in the delete-account function
- **Type:** Liability
- **Category:** A Security
- **Severity:** P3
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - netlify/functions/delete-account.js:85 (`console.log` with uid on Firestore success)
  - netlify/functions/delete-account.js:94 (`console.log` with uid on Auth success)
  - netlify/functions/delete-account.js:87,96 (uid also in warn/error messages)
- **Problem:** The function writes the uid of a user who asked for erasure into Netlify function logs, which sit outside the app deletion path and retention.
- **Impact:** Personal identifiers survive in logs after the user was told everything was erased.
- **Fix:** Files to touch: `netlify/functions/delete-account.js`. Steps: 1) Replace the two `console.log` calls with a single `console.info` of a fixed string (no uid). 2) Log failures with an error code and a short hash of the uid (first 8 hex of sha256) instead of the uid. 3) Update `tests/functions/delete-account.test.js` to assert no log call contains the uid.
- **Acceptance criteria:**
  - `git grep -n "console.log" -- netlify` prints nothing
  - A test asserts the uid string does not appear in any console call during a successful deletion
  - `npm run lint && npm run test` exits 0
- **Depends on:** TEST-001

#### P3: C Bugs and logic

##### [BUG-006] Ignore the Space shortcut when a button or other control has focus in Deep Focus
- **Type:** Liability
- **Category:** C Bugs and logic
- **Severity:** P3
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/pages/DeepFocus.jsx:240-254 (global handler skips only `INPUT`; `e.preventDefault()` runs for every other target)
  - src/pages/DeepFocus.jsx:463-479 (focused START/PAUSE button is also activated by Space)
- **Problem:** With a button focused, Space both activates the button (on key up) and triggers the global toggle (on key down), so the timer can start and pause in one press; the handler also blocks Space in textareas, selects and links.
- **Impact:** The timer behaves unpredictably for keyboard users.
- **Fix:** Files to touch: `src/pages/DeepFocus.jsx`, `tests/pages/DeepFocus.test.jsx`. Steps: 1) Return early when `e.target.closest("button, a, input, textarea, select, [contenteditable]")`. 2) Add tests: Space on body toggles; Space on a focused button does not call the global handler.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/DeepFocus.test.jsx` passes
  - Pressing Space on the focused primary button toggles the timer exactly once
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [BUG-009] Fix the Dashboard calendar title and the year picker range
- **Type:** Liability
- **Category:** C Bugs and logic
- **Severity:** P3
- **Effort:** S
- **Confidence:** Medium
- **Evidence:**
  - src/pages/Dashboard.jsx:445-448 (with no activity selected the title shows `activities[0].name`, while the dots show all activities)
  - src/pages/Dashboard.jsx:1019-1026 (year options span current year -5 to +2 while month navigation is unbounded, so the select can hold a value that is not an option)
- **Problem:** The calendar heading names the first activity when no filter is active, and the year select can display a blank value after navigating past the range.
- **Impact:** Misleading label and a confusing picker.
- **Fix:** Files to touch: `src/pages/Dashboard.jsx`, `tests/pages/Dashboard.test.jsx`. Steps: 1) Use "All Activities" when `selectedActivityId` is null. 2) Build year options from min(current-5, calendar year) to max(current+2, calendar year). 3) Add tests for both.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/Dashboard.test.jsx` passes with both new tests
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [BUG-010] Handle monthly patterns on days 29-31 and the 731-day cap explicitly
- **Type:** Liability
- **Category:** C Bugs and logic
- **Severity:** P3
- **Effort:** S
- **Confidence:** Medium
- **Evidence:**
  - src/context/ScheduleContext.jsx:104-112 (monthly matches `getDate()` so day 31 is skipped in 30-day months)
  - src/context/ScheduleContext.jsx:99,104 (silent cut-off at 731 days)
  - src/pages/ScheduleActivities.jsx:11,632-645 (UI offers days 1-31 and any end date)
- **Problem:** A monthly pattern for the 31st silently produces no entry in short months, and a long date range is silently truncated.
- **Impact:** Habits appear to vanish in some months; users are not told.
- **Fix:** Files to touch: `src/context/ScheduleContext.jsx`, `src/pages/ScheduleActivities.jsx`, `tests/context/ScheduleContext.test.jsx`. Steps: 1) Add an option "use last day of month when the day does not exist" (default on) in the pattern draft and in `generatePatternDates`. 2) Show a notice in the modal when the end date is more than 731 days after the start. 3) Tests for Feb 30/31 and the cap.
- **Acceptance criteria:**
  - `npx vitest run tests/context/ScheduleContext.test.jsx` passes with day-31 and cap tests
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

#### P3: E Consistency

##### [INC-008] Tokenize the Focus, Deep Focus and Clock stylesheets and remove their !important overrides
- **Type:** Improvement
- **Category:** E Consistency
- **Severity:** P3
- **Effort:** L
- **Confidence:** High
- **Evidence:**
  - src/assets/css/focus.css (2717 lines: 97 hex colors, 188 rgba colors, 238 `!important`, 30 `var(--)` uses)
  - src/assets/css/deep-focus.css (1016 lines: 38 hex, 67 rgba, 53 !important, 0 var uses)
  - src/assets/css/clock.css (396 lines: 14 hex, 15 rgba, 0 var uses)
- **Problem:** Three stylesheets bypass the token system almost entirely, and `focus.css` forces its rules with `!important` (238 times), which makes every later override fight specificity.
- **Impact:** Themes do not apply to Focus pages, and every UI change there is risky and slow.
- **Fix:** Do one file per PR (split: `clock.css`, then `deep-focus.css`, then `focus.css`). Files to touch per PR: that one css file plus `src/assets/css/style.css` if a token is added. Steps: 1) List each distinct color and map it to an existing token or add one. 2) Replace values with `var(--token)`. 3) Remove `!important` after fixing selector specificity. 4) Compare screenshots in two themes before and after. Also allowed (named by the acceptance criteria): `src/assets/css/clock.css`, `src/assets/css/focus.css`.
- **Acceptance criteria:**
  - `grep -cE "#[0-9a-fA-F]{3,8}" src/assets/css/clock.css` prints 0 (then the same for the other two files in their PRs)
  - `grep -c "!important" src/assets/css/focus.css` prints 0 after the last PR
  - Visual check of /focus, /deep-focus and /analytics in two themes and both modes
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** INC-006

#### P3: F Architecture and maintainability

##### [ARCH-006] Delete dead code and unused assets
- **Type:** Improvement
- **Category:** F Architecture and maintainability
- **Severity:** P3
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/context/ActivityContext.jsx:16,94-118,200 (`focusLogs`/`logFocusSession` are never called; `git grep -w logFocusSession -- src` shows only the definition)
  - src/api/user.js:127-141 (`acceptTerms` has no caller in src, see INC-004)
  - src/context/ReminderContext.jsx:125-133 (`toggleCompleted` has no UI; used only by a test)
  - public/favicon.svg and public/icons.svg (no reference anywhere in src, index.html or CSS)
  - src/context/AuthContext.jsx:15,17-18,119-122 (`userProfile`, `agreedToTermsAt`, `termsVersion` exposed but unused outside tests)
- **Problem:** Unused state and assets add reading cost and, for `focusLogs`, an unbounded array in the single user document.
- **Impact:** Confusion about which paths are real; extra data in the document.
- **Fix:** Files to touch: `src/context/ActivityContext.jsx`, `src/context/ReminderContext.jsx`, `src/context/AuthContext.jsx`, `public/favicon.svg`, `public/icons.svg`, related tests. Test files: `tests/context/ActivityContext.test.jsx`, `tests/context/ReminderContext.test.jsx`, `tests/context/AuthContext.test.jsx`. Steps: remove each item above, keep reading `focusLogs` in the export (DATA-003) until existing users are migrated. Protected data: removing the write path only, not the stored field.
- **Acceptance criteria:**
  - `git grep -nw "logFocusSession" -- src tests` prints nothing
  - `npm run build && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** INC-004

##### [ARCH-007] Split the other files over 400 lines
- **Type:** Improvement
- **Category:** F Architecture and maintainability
- **Severity:** P3
- **Effort:** M
- **Confidence:** High
- **Evidence:**
  - src/pages/ScheduleActivities.jsx (792 lines; two modals inline at 564-783)
  - src/context/ScheduleContext.jsx (604 lines; 190 lines of pure helpers at 13-203)
  - src/pages/DeepFocus.jsx (621 lines; fullscreen helpers at 7-50)
  - src/pages/Lists.jsx (521) and src/pages/Reminders.jsx (511)
- **Problem:** Pure helpers and modal markup are mixed with state, so files are long and tests must import whole pages to reach a helper.
- **Impact:** Slower review and harder reuse.
- **Fix:** One PR per file. Files to touch for the first PR: `src/utils/schedule.js` (new, move `generatePatternDates`, `computeActivityProgress`, `sanitize*`), `src/context/ScheduleContext.jsx`, `tests/utils/schedule.test.js`. Then extract `PatternModal` and `DateStatusModal` from ScheduleActivities, then `src/utils/fullscreen.js` from DeepFocus. Keep re-exports so existing imports work.
- **Acceptance criteria:**
  - `wc -l` of each touched file is under 400 after its PR
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

#### P3: G Performance

##### [PERF-006] Memoize context values and replace JSON.stringify equality with cheap checks
- **Type:** Improvement
- **Category:** G Performance
- **Severity:** P3
- **Effort:** S
- **Confidence:** Medium
- **Evidence:**
  - src/context/AuthContext.jsx:116-128 and the other context `value` objects (a new object each render re-renders every consumer)
  - src/context/ActivityContext.jsx:56,60; GoalContext.jsx:62; ReminderContext.jsx:61; ListContext.jsx:87; ScheduleContext.jsx:317-329 (deep compare by JSON.stringify on every snapshot)
  - src/pages/Dashboard.jsx:302-364 (a Set per call, executed for each of the 42 calendar cells on every render)
- **Problem:** Unnecessary re-renders and repeated serialization of arrays that can be large.
- **Impact:** Jank on low-end phones as data grows.
- **Fix:** Files to touch: `src/context/AuthContext.jsx`, `src/context/ActivityContext.jsx`, `src/context/GoalContext.jsx`, `src/context/ReminderContext.jsx`, `src/context/ListContext.jsx`, `src/pages/Dashboard.jsx`, `tests/context/renderCount.test.jsx` (new). Steps: 1) Wrap each `value` in `useMemo`. 2) Compare `lastUpdated` (written by every save) instead of stringifying. 3) Precompute dots per date with `useMemo` keyed by schedules/logs/skipped/activities.
- **Acceptance criteria:**
  - `npx vitest run tests/context/renderCount.test.jsx` passes: a consumer does not re-render when an unrelated context changes
  - `npm run test` passes
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

#### P3: H Testing

##### [TEST-005] Strengthen weak assertions and silence the jsdom navigation warning
- **Type:** Improvement
- **Category:** H Testing
- **Severity:** P3
- **Effort:** S
- **Confidence:** Medium
- **Evidence:**
  - tests/pages/Dashboard.test.jsx:518-520 (asserts only that innerHTML changed)
  - `npm run test` prints "Not implemented: navigation to another Document" in the test output
  - `npm run test` reports a fresh jsdom per file (29 environment setups, 4.7 s total)
- **Problem:** One assertion cannot fail for the right reasons, and the warning hides real noise.
- **Impact:** False confidence and noisy output.
- **Fix:** Files to touch: `tests/pages/Dashboard.test.jsx` and the test file that triggers the warning (find it with `npx vitest run --reporter=verbose 2>&1 | grep -n "Not implemented"`). Steps: 1) Assert on the specific text or aria state that changes. 2) Stub `window.location` assignment or the anchor click that triggers navigation.
- **Acceptance criteria:**
  - `npm run test 2>&1 | grep -c "Not implemented"` prints 0
  - `npm run test` passes
- **Depends on:** none

#### P3: I Dependencies

##### [DEP-002] Apply the remaining patch and minor dependency updates
- **Type:** Improvement
- **Category:** I Dependencies
- **Severity:** P3
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - `npm outdated`: @testing-library/user-event 14.6.13 -> 14.6.15; @vitejs/plugin-react 6.3.0 -> 6.3.1; jsdom 31.0.1 -> 31.3.0; oxlint 1.95.0 -> 1.98.0; react-router-dom 7.18.7 -> 7.18.8; vite 8.4.0 -> 8.4.4; vitest 5.1.0 -> 5.1.2
  - `npm outdated`: @testing-library/jest-dom 7.0.1 -> 8.0.0 (major, needs a changelog check)
  - .github/dependabot.yml (present, but updates are still not merged)
- **Problem:** Dependencies lag by several patch releases.
- **Impact:** Missed fixes and larger jumps later.
- **Fix:** Files to touch: `package.json`, `package-lock.json`. Steps: 1) `npm update` for the patch/minor set. 2) Handle jest-dom 8 separately only after reading its changelog. 3) Run lint, test and build.
- **Acceptance criteria:**
  - `npm outdated` lists at most jest-dom
  - `npm run lint && npm run test && npm run build` exits 0
- **Depends on:** DEP-001

##### [DEP-003] Remove unused @types packages
- **Type:** Improvement
- **Category:** I Dependencies
- **Severity:** P3
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - package.json:24-25 (`@types/react`, `@types/react-dom` in devDependencies)
  - `git ls-files "*.ts" "*.tsx" "tsconfig*.json"` returns nothing (no TypeScript in the project)
- **Problem:** Two dev dependencies do nothing in a plain JS project and appear in every outdated report.
- **Impact:** Noise in installs and audits.
- **Fix:** Files to touch: `package.json`, `package-lock.json`. Steps: `npm uninstall @types/react @types/react-dom`; run lint, test, build.
- **Acceptance criteria:**
  - `npm ls @types/react` reports empty
  - `npm run lint && npm run test && npm run build` exits 0
- **Depends on:** none

#### P3: M UX, accessibility and frontend

##### [UX-006] Migrate the Dashboard picker and Deep Focus completion dialogs to the shared Modal
- **Type:** Inconsistency
- **Category:** M UX, accessibility and frontend
- **Severity:** P3
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/pages/Dashboard.jsx:971-1090 (picker overlay)
  - src/pages/DeepFocus.jsx:556-620 (two dialogs with inline styles)
- **Problem:** Same defects as UX-005 on the remaining screens.
- **Impact:** Inconsistent behavior and untokenized styles.
- **Fix:** Files to touch: `src/pages/Dashboard.jsx` (or the picker component from ARCH-002), `src/pages/DeepFocus.jsx`, `tests/pages/Dashboard.test.jsx`, `tests/pages/DeepFocus.test.jsx`. Replace the overlays with `<Modal>`; move inline styles to CSS classes.
- **Acceptance criteria:**
  - `npx vitest run tests/pages/DeepFocus.test.jsx tests/pages/Dashboard.test.jsx` passes
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** INC-005, ARCH-002

##### [UX-009] Show a loading state instead of a blank page while auth initialises
- **Type:** Inconsistency
- **Category:** M UX, accessibility and frontend
- **Severity:** P3
- **Effort:** S
- **Confidence:** High
- **Evidence:**
  - src/context/AuthContext.jsx:131-133 (`{!loading && children}`: renders nothing while loading)
  - src/App.jsx:39-52 (the PrivateRoute spinner, which can therefore never show)
  - .agents/project-profile.yaml rule ui-state-loading-skeleton
- **Problem:** Users see a white screen until Firebase resolves, and the designed loading state is unreachable.
- **Impact:** Perceived slowness and a broken-looking first load.
- **Fix:** Files to touch: `src/context/AuthContext.jsx`, `src/App.jsx`, `tests/context/AuthContext.test.jsx`. Steps: render children always, expose `loading`, and let `PrivateRoute` show the spinner (with `role="status"`); keep tests for the redirect when logged out.
- **Acceptance criteria:**
  - `npx vitest run tests/context/AuthContext.test.jsx` passes
  - Throttled-network check shows a spinner, not a blank page
  - `npm run lint && npm run test` exits 0
  - `python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py` reports 0 failed
- **Depends on:** none

##### [UX-010] Complete index.html metadata and drop the unused font request
- **Type:** Improvement
- **Category:** M UX, accessibility and frontend
- **Severity:** P3
- **Effort:** S
- **Confidence:** Medium
- **Evidence:**
  - index.html:5-11 (favicon and apple-touch-icon are the 437 KB logo.png; links to Google Fonts for Inter, which no stylesheet uses; no description, theme-color or Open Graph tags)
  - `grep -rn "Inter" src/assets/css` returns no font-family use
- **Problem:** The page has no description or share preview, and an unused external font request leaks visitor IPs to a third party for nothing.
- **Impact:** Weaker search and sharing previews, and an avoidable privacy and load cost.
- **Fix:** Files to touch: `index.html`, `public/` (small icon, see PERF-004). Steps: add `meta name="description"`, `theme-color` and Open Graph basics; remove the unused font link and `preconnect`s.
- **Acceptance criteria:**
  - `grep -c "fonts.googleapis" index.html` prints 0
  - `grep -c "og:title" index.html` prints 1
- **Depends on:** SEC-005

#### P3: Q Database and schema

##### [DB-002] Decide one home for schedule logs (root map and logs sub-collection)
- **Type:** Inconsistency
- **Category:** Q Database and schema
- **Severity:** P3
- **Effort:** M
- **Confidence:** Medium
- **Evidence:**
  - src/context/ScheduleContext.jsx:269-290 (reads the `logs` sub-collection whenever the root `logs` map is empty)
  - src/context/ScheduleContext.jsx:380-400 (writes both)
  - docs/data-inventory.md (documents only one of them, and with the wrong fields)
- **Problem:** Same duplication pattern as notes: extra reads on every load and a fallback that can mask an intentionally empty map.
- **Impact:** Extra read cost and a risk of stale logs reappearing.
- **Fix:** PROTECTED DATA: owner approval needed. Steps: choose the canonical store, add a one-time migration like DB-001, drop the fallback read, and update the inventory and export. Also allowed (named by the acceptance criteria): `tests/context/ScheduleContext.test.jsx`.
- **Acceptance criteria:**
  - `npx vitest run tests/context/ScheduleContext.test.jsx` passes with the migration cases
- **Depends on:** DB-001, DOC-002


## 8. Suggested Order of Work

- **Phase 0: owner actions (no code).** CI-004 (branch protection); restrict the Firebase API key and enable App Check (see Open Questions); decide license, legal details, reminders policy.
- **Phase 1: stop the bleeding (P0/P1 and their small prerequisites).** DEP-001, LEGAL-001, SEC-001, SEC-002, TEST-001, DATA-001, ERR-003, UX-001, ARCH-001, DATA-002, ERR-001, DATA-005, BUG-001.
- **Phase 2: safety nets and shared building blocks.** CFG-002, TEST-002, TEST-003, CI-001, CI-002, CI-003, ERR-004, ERR-006, CFG-001, DEP-002, DEP-003, TEST-005, INC-001, BUG-008, DATA-003, DATA-004, TEST-004.
- **Phase 3: correctness and consistency.** INC-002, INC-003, INC-004, INC-006, INC-007, ERR-002, ERR-005, BUG-002 to BUG-006, BUG-009, BUG-010, DATA-006, SEC-003 to SEC-007, ARCH-005, BUG-007.
- **Phase 4: accessibility and legal.** INC-005, UX-002 to UX-005, UX-007 to UX-010, LEGAL-002, LEGAL-003, LEGAL-004.
- **Phase 5: structure and performance.** ARCH-002 to ARCH-004, ARCH-006, ARCH-007, UX-006, PERF-001 to PERF-006, DB-001, DB-002 (owner approval for protected data), INC-008, INC-009, DOC-001, DOC-002, OBS-001, UX-011.

Dependencies are listed per task under **Depends on**; the order above respects them.

### Running a task with `/execute`

For each task, copy its **Fix** field into `.agents/handoff/TEMPLATE.md` as the spec: **Files you may touch** and **Steps** come from Fix, **Acceptance checks** come from Acceptance criteria (one backticked command per bullet), and **Stop conditions** must include "an owner decision or protected data is involved" for tasks marked OWNER or PROTECTED DATA. `tasks.json` has the same content in machine-readable form with `status: "todo"`.

## 9. Open Questions

1. Is the Firebase web API key restricted by HTTP referrer and by API, and is Firebase App Check enabled? This needs console access, which this audit did not have (SEC-001, SEC-004).
2. Do the deployed Firestore rules match `firestore.rules`? There is no `firebase.json`, so the repo cannot show how the rules are deployed (CFG-002).
3. Should reminders actually alert the user (in-app or by Web Notification), or should the claims be removed? This is a product decision (UX-011).
4. What are the owner details for the legal pages: legal entity, address, contact, grievance officer, retention periods and governing law? Nothing may be invented (LEGAL-002). The DPDP minimum-age policy is also unstated.
5. Which license applies (LEGAL-001), and is the repository meant to be public?
6. Which error-reporting provider, if any, is acceptable (OBS-001)? No paid service was assumed.
7. Does BUG-001 (keystroke writes and dropped trailing spaces) reproduce against live Firestore? It was traced from code, not run against a real database, because that is out of scope for this audit.
8. Are the 19 remote branches intentional, and does Netlify have deploy previews and a documented rollback process? Not visible from the repository.
9. Is an end-to-end test layer (Playwright or similar) wanted? None exists today.
10. Is email verification wanted for new accounts? Not implemented today.
11. Mobile and tablet layouts were not checked visually; responsive findings come from the CSS and JSX only.
12. The commit scope `audit` is not in the scope list in `AGENTS.md`. The audit commit uses the message required by the request; add the scope to `.agents/project-profile.yaml` if future audits should follow the format.

## 10. Coverage Appendix

### Folders reviewed

| Folder | Tracked files | Depth |
| --- | --- | --- |
| src/ (54 files: pages, contexts, components, hooks, api, config, 13 stylesheets) | 54 | Every JS/JSX file read. Stylesheets analysed by grep and counts, not read line by line. |
| tests/ | 31 | Setup, utilities and the suites that touch audited code were read; the rest by grep (skips, assertions, mocks). |
| netlify/ | 1 | Read in full. |
| config/ | 2 | Read in full. |
| public/ | 7 | Listed and sized; images are binary and were not opened. |
| docs/ | 3 | Read in full. |
| .github/ | 4 | Read in full. |
| .claude/ | 4 | Read in full. |
| (repo root) files | 17 | package.json, lock file (via npm commands only), vite.config.js, netlify.toml, firestore.rules, README, AGENTS.md, CLAUDE.md, ignore and editor configs read. |
| .agents/ (118 tracked files) | 118 | SAMPLED: project profile (all 388 lines), handoff kit, rules, workflows and lock file read; upstream skill scripts treated as vendored content covered by hashes in build-forge.lock.json; one `shell=True` use noted. |

### Skipped

- `node_modules/`, `dist/`, `.agents/vendor/`: generated or vendored; `.agents/vendor` is gitignored and has no tracked files.
- `package-lock.json`: checked only through `npm ls`, `npm audit` and `npm outdated`.
- `public/assets/images/*.png`: binary; sizes recorded only.
- Upstream skill scripts under `.agents/skills/`: treated as vendored (hashes in `.agents/build-forge.lock.json`); only the profile, handoff kit, rules and workflows were reviewed.

### Limits of this audit

- CSS files were analysed by grep and counts (colors, `!important`, token use, focus rules, undefined tokens), not read line by line.
- Nothing was run against Firebase or Netlify. Findings about runtime behavior (for example BUG-001) were traced from code.
- Category P (AI/LLM) is not applicable. Category R (API) is covered through the single Netlify function.
- Category letters used: A Security; B Data integrity and privacy; C Bugs and logic; D Error handling; E Consistency; F Architecture and maintainability; G Performance; H Testing; I Dependencies; J CI/CD and release; K Configuration and environment; L Observability; M UX, accessibility and frontend; N Legal and compliance; O Documentation; P AI/LLM; Q Database and schema; R API and integrations.

### Commands run

- git status --porcelain; git rev-parse HEAD; git branch -a; git log (counts, history searches)
- gh auth status; gh repo view; gh api repos/vishal-muralidharan/BitHab/branches/main/protection (404: not protected)
- git switch -c audit/full-audit-2026-12-17
- git ls-files (counts per top-level folder; 239 files)
- npm ci
- npm run lint
- npm run test
- npm run build (then git status to confirm the two generated config files were unchanged)
- npm audit; npm outdated; npm ls @grpc/grpc-js
- python3 -I .agents/skills/rules-to-tests/scripts/run_rule_checks.py
- npx oxlint with extra rules (react-hooks/exhaustive-deps, no-unused-vars, eqeqeq, no-array-index-key, no-console) as an exploratory pass only
- git grep / grep / wc / ls / file reads for the secret scan, accessibility, date handling, TODO placeholders, CSS token usage, and line counts
- git log --all -S<key-prefix> and -S"BEGIN PRIVATE KEY" (pickaxe searches; values never printed)
- node scripts in the session scratchpad (outside the repo) to assemble and verify the two audit files
