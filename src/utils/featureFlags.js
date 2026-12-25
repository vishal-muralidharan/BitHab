/**
 * The one list of feature flags. The admin page, the defaults and the checks all read it.
 *
 * To add a flag:
 *   1. Add 1 entry to FEATURE_FLAGS below. The admin page shows it by itself.
 *   2. Check it where the feature is shown: isEnabled('yourKey'), or <Feature flag="yourKey"> around it.
 * tests/utils/flagCoverage.test.js fails when a flag is listed but never checked, or checked but not listed.
 *
 * Defaults are used before Firestore answers, and when the document or a key is missing. A flag only hides a
 * feature. It never deletes data. Activities are the core of BitHab, and sign in, sign out, the legal pages, data
 * export and account deletion must always be reachable, so none of these has a flag.
 *
 * Firestore location: system_config/feature_flags
 */

/**
 * @typedef {object} FeatureFlag
 * @property {string} key      the field name in Firestore. Never rename a key: its saved value would be lost.
 * @property {string} label    the name on the admin page
 * @property {string} group    the heading it is listed under
 * @property {string} description  what people lose when it is off
 * @property {boolean} default
 * @property {string} [confirm]  asked before the flag changes, for a flag that is risky to change
 */

/** @type {FeatureFlag[]} */
export const FEATURE_FLAGS = [
  { key: 'goals', label: 'Goals', group: 'Pages', default: true, description: 'The goals page, its card on the dashboard, goals in search, and goal progress in the focus insights.' },
  { key: 'notes', label: 'Notes', group: 'Pages', default: true, description: 'The notes page, its card on the dashboard, and notes in search.' },
  { key: 'reminders', label: 'Reminders', group: 'Pages', default: true, description: 'The reminders page, its card on the dashboard, reminders in search, and every reminder alert.' },
  { key: 'lists', label: 'Lists', group: 'Pages', default: true, description: 'The lists page, and lists in search.' },
  { key: 'search', label: 'Search', group: 'Pages', default: true, description: 'The search page and its buttons.' },

  { key: 'scheduleActivities', label: 'Schedule activities', group: 'Activities', default: true, description: 'The page that plans activities. Days that are planned already stay on the calendar.' },
  { key: 'history', label: 'Streaks and history', group: 'Activities', default: true, description: 'The page with streaks and the year view. Logging stays.' },

  { key: 'focus', label: 'Focus', group: 'Focus', default: true, description: 'The focus timer, with Deep Focus and the insights.' },
  { key: 'deepFocus', label: 'Deep Focus', group: 'Focus', default: true, description: 'The full screen timer. The normal focus timer stays.' },
  { key: 'focusInsights', label: 'Focus insights', group: 'Focus', default: true, description: 'The charts of focus time. Sessions are still saved.' },

  { key: 'reminderAlerts', label: 'Reminder alerts', group: 'Reminder tools', default: true, description: 'Alerts when a reminder is due. The reminders page stays.' },
  { key: 'calendarExport', label: 'Add to calendar', group: 'Reminder tools', default: true, description: 'The button that saves a reminder as a calendar file.' },

  { key: 'signup', label: 'New accounts', group: 'Accounts', default: true, description: 'The register page. People who have an account can still sign in. A new person can still get in with Google on the login page.' },
  { key: 'changePassword', label: 'Change password', group: 'Accounts', default: true, description: 'The change password button in settings. The reset email on the login page stays.' },

  { key: 'themes', label: 'Theme gallery', group: 'Settings', default: true, description: 'The page that changes the colors. The chosen theme and the light and dark switch stay.' },
  { key: 'restoreData', label: 'Restore from a file', group: 'Settings', default: true, description: 'Loading an exported file back in. The export stays.' },
];

export const DEFAULT_FEATURE_FLAGS = Object.fromEntries(FEATURE_FLAGS.map((flag) => [flag.key, flag.default]));

/**
 * The defaults with the saved values on top. Unknown keys and values that are not true or false are ignored.
 *
 * @param {Record<string, unknown> | null | undefined} saved
 * @returns {Record<string, boolean>}
 */
export function resolveFlags(saved) {
  const flags = { ...DEFAULT_FEATURE_FLAGS };
  for (const key of Object.keys(flags)) {
    if (typeof saved?.[key] === 'boolean') flags[key] = saved[key];
  }
  return flags;
}
