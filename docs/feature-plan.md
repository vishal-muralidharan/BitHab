# Feature plan

Approved by the owner on 2026-12-25. Each item is built on its own branch and merged with its own pull request.

Statuses: Not started, In progress, Done, Blocked. A box is ticked only when a test or an observed result proves it.

These hold for every item:

- Loading, empty and error states are shown. A failed save rolls back and shows an alert.
- It works by keyboard, at 320 px and on desktop, in light and dark.
- New stored fields are optional, so older data keeps working. They are listed in `docs/data-inventory.md` and covered by the export test.
- No item needs an index, a paid service or a secret, and only L7 and L11 change the Firestore rules. L12 is the exception, which is why it is blocked.

## Build order

| # | ID | Name | Size | Depends on | Status | PR |
|---|---|---|---|---|---|---|
| 1 | X1 | Deep Focus without fullscreen support | S | None | Done | [146](https://github.com/vishal-muralidharan/BitHab/pull/146) |
| 2 | X2 | Save the chosen focus subject | S | None | Done | [147](https://github.com/vishal-muralidharan/BitHab/pull/147) |
| 3 | X3 | Notes that share a day | M | None | Done | [148](https://github.com/vishal-muralidharan/BitHab/pull/148) |
| 4 | X4 | "Today" reminder button after 23:00 | S | None | Done | [149](https://github.com/vishal-muralidharan/BitHab/pull/149) |
| 5 | X5 | Count logs on unscheduled days | S | None | Done | [150](https://github.com/vishal-muralidharan/BitHab/pull/150) |
| 6 | X6 | Keyboard focus in the schedule and list dialogs | S | None | Done | [151](https://github.com/vishal-muralidharan/BitHab/pull/151) |
| 7 | X8 | Correct `CLAUDE.md` | S | None | Done | [152](https://github.com/vishal-muralidharan/BitHab/pull/152) |
| 8 | F3 | Ongoing schedules | M | X6 | Done | [153](https://github.com/vishal-muralidharan/BitHab/pull/153) |
| 9 | F1 | Habit streaks and history | M | X5 | Done | [154](https://github.com/vishal-muralidharan/BitHab/pull/154) |
| 10 | F4 | Archive habits | M | F1 | Done | [155](https://github.com/vishal-muralidharan/BitHab/pull/155) |
| 11 | F2 | Today's plan on the dashboard | M | None | Done | [156](https://github.com/vishal-muralidharan/BitHab/pull/156) |
| 12 | F5 | Complete and repeat reminders | M | X4 | Done | [157](https://github.com/vishal-muralidharan/BitHab/pull/157) |
| 13 | F6 | Reminder alerts while BitHab is open | M | F5 | Done | [158](https://github.com/vishal-muralidharan/BitHab/pull/158) |
| 14 | F7 | Add a reminder to your calendar | S | F5 | Done | [159](https://github.com/vishal-muralidharan/BitHab/pull/159) |
| 15 | F10 | Manage your account | S | None | Done | [160](https://github.com/vishal-muralidharan/BitHab/pull/160) |
| 16 | F9 | Goal target dates | S | None | Done | [161](https://github.com/vishal-muralidharan/BitHab/pull/161) |
| 17 | F8 | Search | M | X3, F4, F5 | Done | [162](https://github.com/vishal-muralidharan/BitHab/pull/162) |
| 18 | L1 | Long names on the Focus page | S | None | Done | [164](https://github.com/vishal-muralidharan/BitHab/pull/164) |
| 19 | L2 | Date and time icons in dark mode | S | None | Done | [165](https://github.com/vishal-muralidharan/BitHab/pull/165) |
| 20 | L3 | Edit Goal at 320 px | S | None | Done | [166](https://github.com/vishal-muralidharan/BitHab/pull/166) |
| 21 | L4 | Contrast of small grey text | S | None | Done | [167](https://github.com/vishal-muralidharan/BitHab/pull/167) |
| 22 | L5 | Keep both notes that share a day | M | X3 | Done | [168](https://github.com/vishal-muralidharan/BitHab/pull/168) |
| 23 | L6 | Security headers | S | None | Done | [169](https://github.com/vishal-muralidharan/BitHab/pull/169) |
| 24 | L7 | Database rule tests | M | None | Done | [170](https://github.com/vishal-muralidharan/BitHab/pull/170) |
| 25 | L8 | One home for notes | L | L5 | Done | [171](https://github.com/vishal-muralidharan/BitHab/pull/171) |
| 26 | L9 | One home for logs | M | L8 | Done | [172](https://github.com/vishal-muralidharan/BitHab/pull/172) |
| 27 | L10 | Restore from an export file | L | L8, L9 | Done | [173](https://github.com/vishal-muralidharan/BitHab/pull/173) |
| 28 | L11 | Tighter database rules | M | L7, L8, L9 | Done | [174](https://github.com/vishal-muralidharan/BitHab/pull/174) |
| - | L12 | Push alerts while the app is closed | L | Owner setup | Blocked | |
| - | X7 | Legal placeholders and wrong claims | S | Owner facts | Blocked | |

## Fixes

### X1. Deep Focus without fullscreen support

- [x] Where the browser has no fullscreen support, the overlay does not cover the timer and a session can run and be saved.
- [x] Where fullscreen is supported, it is still required, and leaving it still pauses the timer.
- [x] The fullscreen button is hidden where it cannot work.

### X2. Save the chosen focus subject

- [x] A session is saved under the subject picked on the Focus page.
- [x] With no subject picked, the first subject is used, as before.
- [x] Deep Focus shows which subject the session counts toward.

### X3. Notes that share a day

- [x] "New Note" on a day that already has a note opens that note and stores nothing.
- [x] Moving a note to a day that has a note is refused with a message, and nothing is changed.
- [x] Clearing the text of a note, or taking its star away, reaches another open device.
- [x] A blank note stored earlier for the same day never hides one with text.

### X4. "Today" reminder button after 23:00

- [x] After 23:00 the button picks a time that is still to come today.
- [x] Before 23:00 it still picks the next full hour.

### X5. Count logs on unscheduled days

- [x] "Completed Days" counts a logged day without a schedule.
- [x] The completion rate still covers scheduled days only.

### X6. Keyboard focus in the schedule and list dialogs

- [x] The pattern dialog, the date status dialog and the list editor keep Tab inside, close on Escape and give focus back.

### X7. Legal placeholders and wrong claims

Blocked: the owner has to supply the facts. Nothing is invented.

- [ ] The 21 placeholders are filled in with facts from the owner.
- [ ] Claims about features that do not exist are corrected.

### X8. Correct `CLAUDE.md`

- [x] File sizes, the rule checks and the consent flow are described as they are.

## Features

### F1. Habit streaks and history

A page with the current streak, best streak, 30-day completion rate and a year heatmap for each habit. Worked out from stored schedules and logs, so nothing new is stored.

- [x] A scheduled habit's streak counts scheduled days done in a row.
- [x] Skipped days do not break a streak; a missed past day does.
- [x] Today, if not done yet, does not break a streak.
- [x] A habit with no schedule counts calendar days logged in a row.
- [x] Extra logs on unscheduled days add to the total, not the streak.
- [x] Logging any sub-activity counts for the parent.
- [x] Streaks are correct across month ends, leap days and clock changes.
- [x] No habits, or no logs, shows an empty state with an action.
- [x] Heatmap days have text labels, not colour alone.

Out of scope: badges, sharing, streak freezes.

### F2. Today's plan on the dashboard

For the selected day, due habits come first with "2 of 5 done", and can be skipped there. Nothing new is stored.

- [x] Due habits come before others.
- [x] The count covers due habits and leaves out skipped ones.
- [x] Skip and undo skip work, and the calendar dots update.
- [x] Completing a skipped habit clears the skip.
- [x] "Nothing due" and "All done" states show.
- [x] Habits that are not due can still be logged.
- [x] Past and future days work.

Out of scope: reordering habits, times of day.

### F3. Ongoing schedules

A "No end date" option that keeps a schedule about 60 days ahead. New field: `schedulePatterns.*.ongoing`.

- [x] An ongoing pattern extends when fewer than 30 days remain.
- [x] Extending adds only new dates, so days the user removed stay removed.
- [x] Running twice, or on two devices, gives the same result.
- [x] It still works past the 731-day limit and after a long absence.
- [x] Nothing extends until stored data has loaded.
- [x] Existing patterns keep their end date, with a notice when 7 days or fewer remain.
- [x] Turning it off, editing and clearing all work.

Out of scope: changing how schedules are stored.

### F4. Archive habits

Stop a habit without losing its history, and restore it later. New field: `activities[].archivedAt`.

- [x] Archiving keeps all logs.
- [x] Future unlogged dates and the pattern are removed, after a clear warning.
- [x] Archived habits are hidden from daily logging and scheduling.
- [x] Past calendar dots and the F1 history still show.
- [x] Restore brings the habit back without its old schedule, and says so.
- [x] Delete still works for archived habits.
- [x] If the second save fails, the user is told and can retry.

Out of scope: archiving sub-activities, goals or lists.

### F5. Complete and repeat reminders

Mark reminders done, and repeat them daily, weekly or monthly. New field: `reminders[].repeat`.

- [x] A one-off can be marked done and undone.
- [x] Done items sit in their own section and leave the dashboard's upcoming list.
- [x] Completing a repeating reminder moves it to the next future time.
- [x] Several missed occurrences move forward once.
- [x] Monthly on the 31st uses the last day of shorter months, then returns to the 31st.
- [x] Editing can change or remove the repeat.
- [x] Existing reminders behave as one-offs.

Out of scope: custom rules such as "second Tuesday".

### F6. Reminder alerts while BitHab is open

An in-app alert when a reminder is due, plus an optional browser notification. One new browser-storage item.

- [x] A due reminder alerts once, even with two tabs open.
- [x] A reload does not repeat an alert.
- [x] Reminders missed in the last 24 hours show as one summary on opening.
- [x] Browser permission is asked only after a click.
- [x] Denied or unsupported notifications fall back to the in-app alert, with an explanation.
- [x] Done and Snooze work.
- [x] Alert records are cleared on sign-out and account deletion.
- [x] The app states that alerts need BitHab to be open.

Out of scope: push, email or SMS.

### F7. Add a reminder to your calendar

Download a reminder as an `.ics` file.

- [x] The file has the right text, local time and an alert.
- [x] Repeats carry over.
- [x] Commas, line breaks, emoji and long text are handled.
- [x] A past one-off cannot be exported.
- [x] The user is told that later edits do not sync.

Out of scope: live calendar sync.

### F8. Search

One search across notes, lists, goals, habits and reminders, on data that is already loaded.

- [x] Finds text in titles, contents, list items and subgoals, ignoring case.
- [x] Results are grouped by type with matched text marked.
- [x] Opening a result shows that item.
- [x] Special characters are treated as plain text.
- [x] No results, empty query and not-loaded states show.
- [x] Search text is never stored or put in the address.

Out of scope: typo matching, focus history.

### F9. Goal target dates

An optional date on a goal, with "due soon" and "overdue" labels. New field: `goals[].targetDate`.

- [x] A date can be set, changed and removed.
- [x] Active goals sort by date, with undated goals last.
- [x] Due today is not overdue, and completed goals never are.
- [x] Labels use text as well as colour.
- [x] Existing goals are unchanged.

Out of scope: subgoal dates, numeric targets, calendar display.

### F10. Manage your account

Change the display name and password in Settings. Firebase Authentication only.

- [x] The name saves and shows at once; blank or very long names are refused.
- [x] Changing a password needs the current one and a matching confirmation.
- [x] Wrong, weak or rate-limited attempts show clear messages.
- [x] Google-only accounts see an explanation instead of the password form.
- [x] Passwords are never logged, and are cleared after use.

Out of scope: changing email, linking accounts, two-step sign-in.

## Follow-ups

Approved by the owner on 2026-12-25, after the features above were done.

### L1. Long names on the Focus page

- [x] A subject or task name of 100 or more characters without spaces wraps, and its delete button stays on a 320 px screen and works.
- [x] Short names look as before.

### L2. Date and time icons in dark mode

- [x] The calendar and clock icons are visible in dark mode on Reminders, in its edit dialog and in the schedule pattern dialog.
- [x] Light mode is unchanged.

### L3. Edit Goal at 320 px

- [x] The button that adds a subgoal lines up with the other fields at 320 px, and nothing scrolls sideways.

### L4. Contrast of small grey text

- [x] The secondary text colour has a contrast of 4.5:1 or more on every card and page background, in all themes, light and dark.
- [x] A test computes this from the theme values.

### L5. Keep both notes that share a day

Two entries for one day with different text are both shown, and neither is lost on the next save.

- [x] The second text is kept as a general note that names its day.
- [x] Equal, blank or outdated copies do not make a new note.
- [x] Two devices or tabs that do this at once do not make two copies.
- [x] Deleting the kept note does not bring it back.

### L6. Security headers

- [x] The site sends a content security policy, and headers against framing, content sniffing and unneeded browser features.
- [x] Sign-in, data, account deletion and Deep Focus fullscreen work with these headers.
- [x] Google sign-in is not blocked.
- [x] A test reads the headers from `netlify.toml`.

### L7. Database rule tests

- [x] The owner can read and write their data; another user and a signed-out visitor cannot.
- [x] Deleting the user document and using any other path are refused.
- [x] The tests run against the local emulator only, by their own command and in CI.

The first run found that the owner could delete the user document, although the rules meant to refuse it. That rule is corrected here. The owner publishes it.

### L8. One home for notes

Notes are stored in the user document only. The two sub-collections are read once more, copied, and then left alone. New field: `notesMigratedAt`.

- [x] Notes that exist only in a sub-collection or an older field are copied before anything stops reading them.
- [x] The copy happens only after a complete read from the server, and running it twice changes nothing.
- [x] No old copy is deleted by the move. Deleting a note deletes its old copy too.
- [x] A device with the previous version still open loses nothing.
- [x] The export still holds everything.

The audit (DB-001) planned the opposite, the sub-collections as the home. The user document was chosen because every note is written there first today, so the previous version keeps working next to it. The size limit of the user document stays as it is.

### L9. One home for logs

The same for logs, in the `logs` field of the user document. New field: `logsMigratedAt`.

- [x] Logs that exist only in the sub-collection are copied first, from a complete server read.
- [x] Clearing every log does not bring old ones back.
- [x] No old copy is deleted.

The copies are used only when the user document holds no logs, as before. A day that is in a copy but not in the logs may have been cleared on purpose, so it is not added.

### L10. Restore from an export file

Adds what is missing from an export file. It never overwrites or deletes anything.

- [x] A preview shows how many items would be added, and nothing is written before the user confirms.
- [x] Items that exist already are left as they are; restoring the same file twice adds nothing the second time.
- [x] Name, email, consent and sign-in are never restored.
- [x] A damaged, foreign, too large or older file gives a clear message or is read correctly.
- [x] A restore that would pass the storage limit is refused before the first write.
- [x] After a failure halfway, trying again completes it.

Out of scope: replacing or merging changed items, undoing a restore.

### L11. Tighter database rules

- [x] Only the known sub-collections can be written.
- [x] A known field can only be changed to a value of the right type.
- [x] Older documents with fields of another shape can still be saved.
- [x] Every flow of the app works under the new rules.

The owner publishes the rules. Merging does not.

### L12. Push alerts while the app is closed

Blocked: it needs a web push key made in the Firebase console, a new Netlify variable and a server job that runs every few minutes. None of these can be made from this repository.

What building it takes, besides the setup:

- A service worker, and a stored push token per device that the user can turn off.
- The time zone of each user. Reminders hold a local date and time only.
- A small collection of due times that the server can query, so that it does not read every user document each run.
- A corrected privacy policy and data inventory. Both say that no push messages are sent.

## Later

Ideas that are not approved:

- The red text of an overdue reminder on the dashboard is faint in the light themes (about 3:1).
