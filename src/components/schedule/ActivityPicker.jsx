/** The activities to choose from, and the sub-activities of the chosen one. */
export default function ActivityPicker({ activities, loading, selectedActivity, selectedSubActivityId, onSelectActivity, onSelectSubActivity }) {
  const hasSubActivities = Boolean(selectedActivity?.subActivities?.length);

  return (
    <>
      <p className="section-label">Select an activity to schedule:</p>
      <div id="activity-grid" className="activity-grid">
        {loading ? (
          <p style={{ opacity: 0.7 }}>Loading activities...</p>
        ) : activities.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)' }}>No activities created yet.</p>
        ) : (
          activities.map(activity => {
            const isSelected = selectedActivity?.id === activity.id;
            return (
              <button
                type="button"
                key={activity.id}
                aria-pressed={isSelected}
                className={`activity-card ${isSelected ? 'selected' : ''}`}
                onClick={() => onSelectActivity(activity.id)}
              >
                <div className="activity-card-color" aria-hidden="true"></div>
                <div className="activity-card-content">
                  <div className="activity-card-name">{activity.name}</div>
                  {activity.subActivities && activity.subActivities.length > 0 && (
                    <div className="activity-card-meta">
                      {activity.subActivities.length} sub-activities
                    </div>
                  )}
                </div>
                {isSelected && (
                  <i className="fas fa-check-circle activity-card-check" aria-hidden="true"></i>
                )}
              </button>
            );
          })
        )}
      </div>

      {hasSubActivities && (
        <div id="subactivity-section" className="subactivity-section">
          <p className="section-label">Select a sub-activity (or schedule whole activity):</p>
          <div id="subactivity-grid" className="subactivity-grid">
            {selectedActivity.subActivities.map(sub => {
              const isSubSelected = selectedSubActivityId === sub.id;
              return (
                <button
                  type="button"
                  key={sub.id}
                  aria-pressed={isSubSelected}
                  className={`subactivity-card ${isSubSelected ? 'selected' : ''}`}
                  onClick={() => onSelectSubActivity(isSubSelected ? null : sub.id)}
                >
                  <div
                    className="activity-card-color"
                    style={{ backgroundColor: sub.color || 'var(--accent-primary)' }}
                    aria-hidden="true"
                  ></div>
                  <div className="activity-card-content">
                    <div className="activity-card-name">{sub.name}</div>
                  </div>
                  {isSubSelected && (
                    <i className="fas fa-check-circle activity-card-check" aria-hidden="true"></i>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
