# Feature plan

Approved by the owner on 2026-12-25. Each item is built on its own branch and merged with its own pull request.

Statuses: Not started, In progress, Done, Blocked. A box is ticked only when a test or an observed result proves it.

These hold for every item:

- Loading, empty and error states are shown. A failed save rolls back and shows an alert.
- It works by keyboard, at 320 px and on desktop, in light and dark.
- New stored fields are optional, so older data keeps working. They are listed in `docs/data-inventory.md` and covered by the export test.
- No item needs a Firestore rules change, an index, a paid service or a secret.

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

## Later

Ideas that are not approved:

- Push alerts while the app is closed. Needs a scheduled server, stored device tokens and secrets.
- Restore from an export file.
- One home for notes and for logs (DB-001 and DB-002 in `docs/audit/AUDIT_TASKS.md`).
- Focus page: a very long subject name without spaces pushes its delete button off a 320 px screen.
- Reminders page: the calendar and clock icons in the date and time fields are hard to see in dark mode.
- Edit Goal dialog: the button that adds a subgoal reaches past the other fields on a 320 px screen.
- Small grey text has a contrast of about 4.1:1 on some cards in two light themes; 4.5:1 is the minimum.
- Two notes with different text stored for one day: only one is shown (new ones can no longer be made).
- Security headers, Firestore rules tests and tighter rules (SEC-003, TEST-002, SEC-004).
