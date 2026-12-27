# Blueprint Rule Candidates

Proposed candidates from codebase facts. User confirmation required before adding to profile.

- **ui-no-native-checkbox** (design): Avoid raw HTML native checkbox control; use the themed primitive.
  - Evidence: `Found 7 native checkbox uses outside primitives.`
- **ui-no-native-file** (design): Avoid raw HTML native file control; use the themed primitive.
  - Evidence: `Found 1 native file uses outside primitives.`
- **ui-no-native-pickers** (design): Never use native browser date, time, month, week, datetime-local or color inputs. Use the project's themed picker primitives.
  - Evidence: `Found 6 native picker uses outside primitives: src/components/schedule/PatternModal.jsx:123, src/components/schedule/PatternModal.jsx:137, src/pages/Goals.jsx:362`
- **ui-no-native-pickers** (design): Never use native browser date, time, month, week, datetime-local or color inputs. Use the project's themed picker primitives.
  - Evidence: `Found 2 native picker uses outside primitives: src/pages/Reminders.jsx:344, src/pages/Reminders.jsx:446`
- **ui-no-native-pickers** (design): Never use native browser date, time, month, week, datetime-local or color inputs. Use the project's themed picker primitives.
  - Evidence: `Found 2 native picker uses outside primitives: src/pages/Activities.jsx:325, src/pages/Activities.jsx:403`
- **ui-no-native-selects** (design): Avoid raw HTML <select>; use the design system Select primitive.
  - Evidence: `Found 5 native select uses outside primitives: src/components/dashboard/YearMonthPicker.jsx:32, src/components/dashboard/YearMonthPicker.jsx:45, src/components/dashboard/YearMonthPicker.jsx:58`
- **ui-no-native-textarea** (design): Avoid raw HTML native textarea control; use the themed primitive.
  - Evidence: `Found 2 native textarea uses outside primitives.`
- **process-primitive-gap-dialog** (process): Create the primitive first, in its own commit, before using the control.
  - Evidence: `Low-level widget (Modal) exists without a themed dialog primitive.`
