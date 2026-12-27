import { formatPatternSummary } from '../../utils/patternDraft';

/** How far the selected activity has got, and its saved pattern. */
export default function ActivityProgress({ hasTarget, progress, activePattern }) {
  return (
    <div className="schedule-stats-section">
      <div className="stats-card">
        <h3>Activity Progress</h3>
        <div id="activity-stats" className="activity-stats">
          {!hasTarget ? (
            <div className="stat-placeholder">
              <i className="fas fa-chart-line" aria-hidden="true"></i>
              <p>Select an activity to view progress</p>
            </div>
          ) : (
            <>
              <div className="schedule-stats-grid">
                <div className="stat-tile">
                  <span className="stat-label">Scheduled Days</span>
                  <span className="stat-value" data-testid="stat-scheduled">{progress.totalScheduled}</span>
                </div>
                <div className="stat-tile">
                  <span className="stat-label">Completed Days</span>
                  <span className="stat-value success" data-testid="stat-completed">{progress.totalLogged}</span>
                </div>
                <div className="stat-tile">
                  <span className="stat-label">Skipped Days</span>
                  <span className="stat-value warning" data-testid="stat-skipped">{progress.totalSkipped}</span>
                </div>
                <div className="stat-tile">
                  <span className="stat-label">Completion Rate</span>
                  <span className="stat-value accent" data-testid="stat-rate">{progress.completionRate}%</span>
                </div>
              </div>

              <div className="progress-container">
                <div className="progress-label">
                  <span>Evaluated to date ({progress.totalCompleted}/{progress.evaluatedCount})</span>
                  <span>{progress.completionRate}%</span>
                </div>
                <div className="progress-bar">
                  <div
                    className="progress-fill"
                    style={{ width: `${progress.completionRate}%` }}
                  ></div>
                </div>
              </div>

              {activePattern && (
                <div className="active-pattern-summary">
                  <strong>Saved Pattern</strong>
                  <span>{formatPatternSummary(activePattern)}</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
