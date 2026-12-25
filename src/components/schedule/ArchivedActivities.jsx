import { formatLocalDateStr, parseLocalDateStr } from '../../utils/date';

const archivedOn = (activity) => (
  parseLocalDateStr(formatLocalDateStr(new Date(activity.archivedAt)))
    ?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
);

/** The archived habits, below the active ones. `hasSchedule` tells that archiving could not remove the schedule. */
export default function ArchivedActivities({ activities, hasSchedule, onRemoveSchedule, onRestore, onDelete }) {
  if (activities.length === 0) return null;

  return (
    <section className="archived-activities" aria-labelledby="archived-title">
      <h2 id="archived-title">Archived ({activities.length})</h2>
      <ul>
        {activities.map(activity => (
          <li key={activity.id} data-id={activity.id}>
            <div className="archived-row">
              <div className="archived-name">
                <span>{activity.name}</span>
                <small>Archived on {archivedOn(activity)}</small>
              </div>
              <button type="button" className="archived-restore" aria-label={`Restore ${activity.name}`} onClick={() => onRestore(activity)}>
                <i className="fas fa-undo" aria-hidden="true"></i> Restore
              </button>
              <button type="button" className="remove-btn delete-btn" aria-label={`Delete ${activity.name}`} onClick={() => onDelete(activity)}>
                <i className="fas fa-trash" aria-hidden="true"></i>
              </button>
            </div>
            {hasSchedule(activity) && (
              <div className="lists-error-alert" role="alert">
                <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
                <span>Its schedule is still there.</span>
                <button type="button" className="lists-error-dismiss" onClick={() => onRemoveSchedule(activity)}>Remove schedule</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
