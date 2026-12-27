# UI Component Blueprint

Extracted UI components, props contracts, variants, and state primitives.

## Component catalog

- **Component: BottomNav**
  - Evidence: `src/components/layout/BottomNav.jsx:7` (confidence: high)
  - Props: `unknown`
  - Variants: none
- **Component: Header**
  - Evidence: `src/components/layout/Header.jsx:8` (confidence: high)
  - Props: `unknown`
  - Variants: none
- **Component: Layout**
  - Evidence: `src/components/layout/Layout.jsx:7` (confidence: high)
  - Props: `unknown`
  - Variants: none
- **Component: LegalFooter**
  - Evidence: `src/components/layout/LegalFooter.jsx:7` (confidence: high)
  - Props: `unknown`
  - Variants: none
- **Component: MobileTopbar**
  - Evidence: `src/components/layout/MobileTopbar.jsx:5` (confidence: high)
  - Props: `unknown`
  - Variants: none
- **Component: PublicLegalLayout**
  - Evidence: `src/components/layout/PublicLegalLayout.jsx:6` (confidence: high)
  - Props: `unknown`
  - Variants: none
- **Component: TermsAgreementModal**
  - Evidence: `src/components/layout/TermsAgreementModal.jsx:9` (confidence: high)
  - Props: `unknown`
  - Variants: none

## Form controls

| Control family | Themed primitive | Native uses | Status |
|---|---|---|---|
| date | none | 6 (src/components/schedule/PatternModal.jsx:123, src/components/schedule/PatternModal.jsx:137, src/pages/Goals.jsx:362) | violation |
| time | none | 2 (src/pages/Reminders.jsx:344, src/pages/Reminders.jsx:446) | violation |
| color | none | 2 (src/pages/Activities.jsx:325, src/pages/Activities.jsx:403) | violation |
| select | none | 5 (src/components/dashboard/YearMonthPicker.jsx:32, src/components/dashboard/YearMonthPicker.jsx:45, src/components/dashboard/YearMonthPicker.jsx:58) | violation |
| dialog | none | 0 | gap |
| textarea | none | 2 (src/components/dashboard/NotesCard.jsx:46, src/pages/Notes.jsx:422) | violation |
| range | none | 0 | ok |
| file | none | 1 (src/components/settings/RestoreDataModal.jsx:55) | violation |
| checkbox | none | 7 (src/components/schedule/PatternModal.jsx:87, src/components/schedule/PatternModal.jsx:149, src/pages/Focus.jsx:219) | violation |
| radio | none | 0 | ok |

## State primitives and alerts

- Primitive: `Alert` (`src/components/schedule/AlertSettings.jsx:1`)
- Primitive: `Alert` (`src/components/schedule/ReminderAlerts.jsx:1`)
- Primitive: `Alert` (`src/utils/reminderAlerts.js:1`)
- Primitive: `Alert` (`tests/components/ReminderAlerts.test.jsx:1`)
- Primitive: `Error` (`src/components/common/ErrorBoundary.jsx:1`)
- Primitive: `Error` (`src/utils/authErrors.js:1`)
- Primitive: `Error` (`src/utils/reportError.js:1`)
- Primitive: `Error` (`tests/components/ErrorBoundary.test.jsx:1`)
- Primitive: `Error` (`tests/utils/reportError.test.js:1`)
- Primitive: `Modal` (`src/components/common/ConfirmModal.jsx:1`)
- Primitive: `Modal` (`src/components/common/Modal.jsx:1`)
- Primitive: `Modal` (`src/components/layout/TermsAgreementModal.jsx:1`)
- Primitive: `Modal` (`src/components/schedule/DateStatusModal.jsx:1`)
- Primitive: `Modal` (`src/components/schedule/PatternModal.jsx:1`)
- Primitive: `Modal` (`src/components/settings/ChangeNameModal.jsx:1`)
- Primitive: `Modal` (`src/components/settings/ChangePasswordModal.jsx:1`)
- Primitive: `Modal` (`src/components/settings/RestoreDataModal.jsx:1`)
- Primitive: `Modal` (`tests/components/ConfirmModal.test.jsx:1`)
- Primitive: `Modal` (`tests/components/Modal.test.jsx:1`)
- Primitive: `Modal` (`tests/components/RestoreDataModal.test.jsx:1`)
- Primitive: `Modal` (`tests/components/TermsAgreementModal.test.jsx:1`)
- Primitive: `role='alert'` (`src/admin/AdminLogin.jsx:38`)
- Primitive: `role='alert'` (`src/components/common/ErrorBoundary.jsx:54`)
- Primitive: `role='alert'` (`src/components/focus/UnsavedSessions.jsx:5`)
- Primitive: `role='alert'` (`src/components/schedule/ArchivedActivities.jsx:31`)
- Primitive: `role='alert'` (`src/components/schedule/ReminderAlerts.jsx:104`)
- Primitive: `role='alert'` (`src/components/schedule/ReminderAlerts.jsx:91`)
- Primitive: `role='alert'` (`src/components/settings/ChangeNameModal.jsx:56`)
- Primitive: `role='alert'` (`src/components/settings/ChangePasswordModal.jsx:76`)
- Primitive: `role='alert'` (`src/components/settings/RestoreDataModal.jsx:97`)
- Primitive: `role='alert'` (`src/pages/Activities.jsx:208`)
- Primitive: `role='alert'` (`src/pages/Analytics.jsx:184`)
- Primitive: `role='alert'` (`src/pages/Dashboard.jsx:238`)
- Primitive: `role='alert'` (`src/pages/DeepFocus.jsx:312`)
- Primitive: `role='alert'` (`src/pages/DeepFocus.jsx:319`)
- Primitive: `role='alert'` (`src/pages/Focus.jsx:107`)
- Primitive: `role='alert'` (`src/pages/Focus.jsx:114`)
- Primitive: `role='alert'` (`src/pages/Goals.jsx:275`)
- Primitive: `role='alert'` (`src/pages/Goals.jsx:388`)
- Primitive: `role='alert'` (`src/pages/History.jsx:96`)
- Primitive: `role='alert'` (`src/pages/Lists.jsx:174`)
- Primitive: `role='alert'` (`src/pages/Login.jsx:104`)
- Primitive: `role='alert'` (`src/pages/Notes.jsx:324`)
- Primitive: `role='alert'` (`src/pages/Notes.jsx:350`)
- Primitive: `role='alert'` (`src/pages/Register.jsx:79`)
- Primitive: `role='alert'` (`src/pages/Reminders.jsx:250`)
- Primitive: `role='alert'` (`src/pages/ResetPassword.jsx:49`)
- Primitive: `role='alert'` (`src/pages/ScheduleActivities.jsx:256`)
- Primitive: `role='alert'` (`src/pages/Search.jsx:73`)
- Primitive: `role='alert'` (`src/pages/Settings.jsx:463`)
- Primitive: `role='alert'` (`src/pages/Settings.jsx:470`)
- Primitive: `role='alert'` (`tests/pages/Lists.test.jsx:233`)
- Primitive: `role='alert'` (`tests/pages/ScheduleActivities.test.jsx:210`)

## Low level widgets

- `Modal`: `src/components/layout/TermsAgreementModal.jsx:1`

<!-- BEGIN CUSTOM: contracts -->
<!-- END CUSTOM: contracts -->
