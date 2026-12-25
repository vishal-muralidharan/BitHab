import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useActivities } from '../context/ActivityContext';
import { useFeatureFlags } from '../context/FeatureFlagContext';
import { useGoals } from '../context/GoalContext';
import { useLists } from '../context/ListContext';
import { useNotes } from '../context/NoteContext';
import { useReminders } from '../context/ReminderContext';
import { markMatches, searchAll, searchPattern, SEARCH_KINDS } from '../utils/search';
import '../assets/css/search.css';

const MAX_RESULTS = 50;
const MAX_LINES = 3;

const labelsOf = (kinds) => kinds.map(({ label }) => label.toLowerCase()).join(', ');
// "notes, lists and goals"
const sentenceOf = (kinds) => labelsOf(kinds).replace(/, ([^,]*)$/, ' and $1');

function Marked({ text, pattern }) {
  return markMatches(text, pattern).map((part, i) => (
    part.isMatch ? <mark key={i}>{part.text}</mark> : part.text
  ));
}

/** The search text stays in this page: it is not stored, sent, or put in the address. */
export default function Search() {
  const [query, setQuery] = useState('');
  const { isEnabled } = useFeatureFlags();
  const { notes, status: notesStatus } = useNotes();
  const { lists, status: listsStatus } = useLists();
  const { goals, status: goalsStatus } = useGoals();
  const { activities, status: activitiesStatus } = useActivities();
  const { reminders, status: remindersStatus } = useReminders();

  const statuses = { notes: notesStatus, lists: listsStatus, goals: goalsStatus, activities: activitiesStatus, reminders: remindersStatus };
  // Each kind has the key of its feature flag. Activities have none, so they always show.
  const kinds = SEARCH_KINDS.filter(({ kind }) => isEnabled(kind));
  const failed = kinds.filter(({ kind }) => statuses[kind] === 'error');
  const unread = kinds.filter(({ kind }) => statuses[kind] === 'loading');

  const pattern = useMemo(() => searchPattern(query), [query]);
  const allGroups = useMemo(
    () => searchAll({ notes, lists, goals, activities, reminders }, query),
    [notes, lists, goals, activities, reminders, query]
  );
  const groups = allGroups.filter(({ kind }) => isEnabled(kind));
  const total = groups.reduce((sum, group) => sum + group.results.length, 0);

  let message = `Search in your ${sentenceOf(kinds)}.`;
  if (pattern && total > 0) message = total === 1 ? '1 result' : `${total} results`;
  else if (pattern && unread.length > 0) message = 'Nothing found so far.';
  else if (pattern) message = 'Nothing found. Try another word, or a part of it.';

  return (
    <div className="management-column search-page">
      <div className="page-header">
        <h1>Search</h1>
      </div>

      <label htmlFor="search-input" className="visually-hidden">Search</label>
      <input
        id="search-input"
        type="search"
        className="search-input"
        placeholder="Search"
        autoComplete="off"
        value={query}
        onChange={e => setQuery(e.target.value)}
        autoFocus
      />

      {failed.length > 0 && (
        <div className="lists-error-alert" role="alert">
          <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
          <span>Could not load your {labelsOf(failed)}, so they are not searched.</span>
          <button type="button" className="lists-error-dismiss" onClick={() => window.location.reload()}>Reload</button>
        </div>
      )}
      <p className="search-message" role="status">
        {message}
        {unread.length > 0 && ` Still loading your ${labelsOf(unread)}.`}
      </p>

      {groups.map(({ kind, label, icon, path, results }) => (
        <section key={kind} className="search-group" aria-labelledby={`search-${kind}`}>
          <h2 id={`search-${kind}`}>
            <i className={`fas ${icon}`} aria-hidden="true"></i> {label} ({results.length})
          </h2>
          <ul>
            {results.slice(0, MAX_RESULTS).map(({ id, openId, title, isTitleMatch, detail, lines }) => (
              <li key={id}>
                <Link to={path} state={{ open: { id, openId } }} className="search-result">
                  <span className="search-title">
                    {isTitleMatch ? <Marked text={title} pattern={pattern} /> : title}
                  </span>
                  {detail && <span className="search-detail">{detail}</span>}
                  {lines.slice(0, MAX_LINES).map((line, i) => (
                    <span key={i} className="search-line"><Marked text={line} pattern={pattern} /></span>
                  ))}
                  {lines.length > MAX_LINES && <span className="search-detail">and {lines.length - MAX_LINES} more</span>}
                </Link>
              </li>
            ))}
          </ul>
          {results.length > MAX_RESULTS && (
            <p className="search-message">Showing the first {MAX_RESULTS}. Type more to find the others.</p>
          )}
        </section>
      ))}
    </div>
  );
}
