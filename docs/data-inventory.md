# BitHab Personal Data Inventory

This document lists the personal and application data **BitHab** stores, field by field. It is the reference for the Privacy Policy, the Digital Personal Data Protection (DPDP) Act disclosures and the data export. Update it when a write in `src/` changes.

"Export" is the key in the file made by `exportUserData()` (`src/api/user.js`). "Deletion" is what the `delete-account` function removes: it deletes the Supabase Auth record, and the database deletes every row of that user in the same transaction.

The data is in Supabase (Postgres), as the same documents that BitHab had in Firestore. `users/{userId}` is a row of `user_documents`, a document of a sub-collection is a row of `user_subdocuments`, and `system_config/{id}` is a row of `system_config`; the fields are in the `data` column. Each row also has `version` and `updated_at`, which the database sets. `supabase/migrations` holds the tables and the access rules.

---

## 1. Account and consent

| Field | Type | Stored in | Written by | Export | Deletion |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `uid` | string (UUID) | Supabase Auth | Supabase Auth | `user_id` | Yes |
| `email`, `displayName`, `photoURL` | string | Supabase Auth | Supabase Auth (`displayName` and `photoURL` come from Google; `displayName` can be changed in `src/pages/Settings.jsx`) | `profile.email`, `profile.display_name`, `profile.photo_url` | Yes |
| `providerId` | string | Supabase Auth | Supabase Auth | `profile.provider_ids` | Yes |
| Password hash | string | Supabase Auth | Supabase Auth; for an account from Firebase, the hash it had there | Not exported | Yes |
| `firebase_uid`, `firebase_created_at`, `imported_without_password` | string, string, boolean, in `app_metadata`. Only on accounts that came from Firebase | Supabase Auth | `scripts/migrate/import.js` | Not exported (`firebase_created_at` is the join date) | Yes |
| `agreed_to_terms` | boolean | `users/{userId}` | `src/context/AuthContext.jsx` | `profile.agreed_to_terms` | Yes |
| `agreed_to_terms_at` | timestamp | `users/{userId}` | `src/context/AuthContext.jsx` | `profile.agreed_to_terms_at` | Yes |
| `terms_version` | string | `users/{userId}` | `src/context/AuthContext.jsx` | `profile.terms_version` | Yes |

`system_config/feature_flags` holds no personal data: only which features are on, for everyone (`src/utils/featureFlags.js`).

## 2. User document: `users/{userId}`

| Field | Type and contents | Written by | Export | Deletion |
| :--- | :--- | :--- | :--- | :--- |
| `themePreferences` | `currentTheme` (string), `isDarkMode` (boolean), `lastUpdated` (number) | `src/context/ThemeContext.jsx` | `profile.theme`, `profile.isDarkMode`, `profile.last_updated` | Yes |
| `activities` | array: `id`, `name`, `createdAt` (number), `subActivities` (`id`, `name`, `color`), `archivedAt` (number, only while archived) | `src/context/ActivityContext.jsx` | `activities` | Yes |
| `focusLogs` | array: `id`, `activityId`, `duration` (seconds), `timestamp` (number). Nothing adds to it; older accounts may hold entries | Nothing writes it | `focus_logs` | Yes |
| `goals` | array: `id`, `name`, `title`, `completed`, `createdAt`, `subgoals` (`id`, `name`, `completed`, `createdAt`), and `targetDate` (YYYY-MM-DD) only when one is set. Older goals may also hold `current` and `target` | `src/context/GoalContext.jsx` | `goals` | Yes |
| `reminders` | array: `id`, `text`, `date` (`YYYY-MM-DD`), `time` (`HH:mm`), `completed`, `createdAt`, and for a repeating one `repeat`: `type` (`daily`, `weekly`, `monthly`) and `monthDay` (1 to 31, monthly only) | `src/context/ReminderContext.jsx` | `reminders` | Yes |
| `lists` | array: `id`, `title`, `type` (`checklist`, `todo`, `numbered`, `bulleted`), `createdAt`, `items` (`id`, `text`, `completed`) | `src/context/ListContext.jsx` | `lists` | Yes |
| `schedules` | map of date to activity and sub-activity ids | `src/context/ScheduleContext.jsx`, `src/api/schedule.js` | `schedules` | Yes |
| `logs` | map of date to completed ids. The only home of logs | `src/context/ScheduleContext.jsx`, `src/api/schedule.js` | `logs.calendar_logs` | Yes |
| `logsMigratedAt` | number, set when the schedule or a log is saved and when the older copies are taken over. While it is there, the older copies are not read | `src/context/ScheduleContext.jsx`, `src/api/schedule.js` | `logs.migrated_at` | Yes |
| `scheduleSkipped` | map of date to skipped ids | `src/context/ScheduleContext.jsx` | `schedule_skipped` | Yes |
| `schedulePatterns` | map of id to `type` (`weekly`, `monthly`, `interval`), `weekdays`, `monthDays`, `everyDays`, `useLastDay`, `startDate`, `endDate`, `ongoing` (boolean: no end date, and `endDate` is the day the schedule is filled up to), `updatedAt` | `src/context/ScheduleContext.jsx`, `src/api/schedule.js` | `schedule_patterns` | Yes |
| `notes` | array: `id`, `type` (`daily`, `general`), `title`, `date`, `content`, `favorite`, `isFavorite`, `createdAt`, `updatedAt`. The only home of notes | `src/context/NoteContext.jsx` | `notes.legacy_notes` | Yes |
| `notesMigratedAt` | number, set when notes are saved and when the older copies are taken over. While it is there, the older copies are not read | `src/context/NoteContext.jsx` | `notes.migrated_at` | Yes |
| `focusData` | `subjects` (array), `tasks` (array), `completedTasks` (map), `targetDuration` (minutes) | `src/context/FocusContext.jsx` | `focus_data` | Yes |
| `lastUpdated` | number, time of the last write | most contexts | Not exported | Yes |
| `lastUpdatedBy` | string, which part of the app wrote last | goals, reminders and notes contexts, `src/api/user.js` (restore) | Not exported | Yes |

### Fields that older versions wrote

The app no longer writes these. It reads the two notes fields once per account, together with the copies in section 3, and then sets `notesMigratedAt`. No version in this repository wrote `dailyNotes` or `generalNotes`; they are read and exported if present.

| Field | Read by | Export | Deletion |
| :--- | :--- | :--- | :--- |
| `dailyNotes`, `generalNotes` (maps on the user document) | `src/context/NoteContext.jsx` | `notes.legacy_daily_notes`, `notes.legacy_general_notes`, as stored | Yes |
| `theme`, `isDarkMode` (on the user document) | `src/api/user.js` only | Used when `themePreferences` is absent | Yes |

## 3. Sub-collections of `users/{userId}`

| Path | Fields | Written by | Export | Deletion |
| :--- | :--- | :--- | :--- | :--- |
| `notes/{date}` | `note`, `content`, `date`, `type`, `favorite`, `updatedAt` | Nothing writes it: a copy from an older version. `src/context/NoteContext.jsx` deletes it with its note | `notes.daily_notes` | Yes |
| `generalNotes/{noteId}` | `title`, `note`, `content`, `type`, `favorite`, `updatedAt` | Nothing writes it: a copy from an older version. `src/context/NoteContext.jsx` deletes it with its note | `notes.general_notes` | Yes |
| `logs/{date}` | `loggedSubActivityIds` (array), `lastUpdated` | Nothing writes it: a copy from an older version | `logs.daily_log_documents` | Yes |
| `focusSessions/{sessionId}` | `userId`, `startTime`, `endTime`, `duration` (minutes), `subject`, `goalId` (holds a task name), `deep`, `targetDuration`, `completed`, `date`, `createdAt` | `src/context/FocusContext.jsx` | `focus_sessions` | Yes |

Older documents in these sub-collections may hold further fields. The export includes every field of each document.

## 4. Stored in the browser

| Item | Contents | Written by | Removed |
| :--- | :--- | :--- | :--- |
| `localStorage` `bithab-theme-preferences` | `currentTheme`, `isDarkMode`, `updatedAt` | `src/context/ThemeContext.jsx` | On account deletion, on this device only (`src/pages/Settings.jsx`) |
| `localStorage` `bithab-reminder-alerts` | `uid`, `seen` (map of reminder id, date and time to 0, or to the time until which it is snoozed) | `src/utils/reminderAlerts.js` | On sign-out and account deletion; entries after 2 days |
| `localStorage` `sb-…-auth-token` | sign-in tokens and the profile of the session. The admin area has its own, in `sessionStorage` | Supabase SDK | On sign-out |

## 5. Processing

- **Third-party data processors:**
  1. **Supabase:** sign-in (Supabase Auth) and the database (Postgres). **Google** only confirms the identity of users who sign in with Google.
  2. **Vercel:** hosts the static app and runs the `delete-account` function.
  3. **Sentry:** Receives error reports from the browser and log lines from the function, only when `SENTRY_DSN` is set.
     - Browser: error type and scrubbed message, stack trace, component names, page address without query or hash, user agent. `src/utils/sentryReporter.js` lists every field that is sent.
     - Function: event name and error code. The hashed uid stays in the Vercel log.
     - Not attached: uid, email, notes or other typed text, cookies, clicks, console output, session replay.
     - IP address: Sentry sees it on the connection. The SDK tells Sentry not to store it. Sentry may still derive an approximate location.
     - Retention: up to 90 days for errors (30 on the Sentry Developer plan, 90 during a trial or on a paid plan), 30 days for logs.
- **Function logs:** `delete-account` logs events with a shortened hash of the `uid` and an error type. They are kept by Vercel, and by Sentry without the hash when `SENTRY_DSN` is set. They are not part of the export or of account deletion.
- **No third-party analytics or tracking:** no analytics service, marketing cookies, tracking pixels or advertising SDKs.
- **Reminders** run in the app only, while it is open. When the user turns it on, the page itself also shows them as browser notifications. No push notifications, emails or SMS messages are sent.

## 6. Export

The export is JSON named `bithab-data-export-YYYY-MM-DD.json`. If any sub-collection cannot be read, the export fails instead of leaving it out.

### Restore

`restoreUserData()` in `src/api/user.js` adds what is missing from an export file. `planRestore()` in `src/utils/restore.js` decides what that is.

- It writes the same fields as the app, in the shapes of sections 2 and 3. It drops fields it does not know. A new field in the data layer has to be added there too.
- An item that exists, by its id, stays as it is. So a sub-activity, subgoal or list entry that was deleted from it does not come back, and logs of such a sub-activity are left out. A day has one note, so a note on a day that has one is not added.
- Logs are added for every activity that exists. Planned days, skipped days and patterns are added only for activities that the restore adds.
- Never restored: the profile, the consent, the theme and the timer length.
- The file is read in the browser and is not sent anywhere else.

## 7. Account deletion

The `delete-account` function requires a sign-in from the last five minutes. It deletes the sign-in record; the tables refer to it with `on delete cascade`, so the documents go in the same transaction. If that fails, nothing is deleted and the user can try again.

The copy of the data in Firebase, and the dump that `scripts/migrate/export.js` made, are not part of this. They have to be deleted by hand after the move: see `docs/move-to-supabase.md`.
