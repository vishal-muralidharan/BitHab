import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isElementOverflowing } from '../../utils/dom';
import { planForDay } from '../../utils/schedule';

function planSummary({ dueCount, total, done }) {
  if (dueCount === 0) return 'Nothing due';
  if (total === 0) return 'Everything due is skipped';
  return done === total ? `All done: ${done} of ${total}` : `${done} of ${total} done`;
}

// The page keeps the two expanded flags, because its layout class reads them
export default function ActivitiesCard({
  activities,
  loading: activitiesLoading,
  selectedDateStr,
  dateLabel,
  isMobileViewport,
  expanded: activitiesExpanded,
  onExpandedChange: setActivitiesExpanded,
  inlineExpanded: inlineLoggingExpanded,
  onInlineExpandedChange: setInlineLoggingExpanded,
  selectedActivityId,
  onSelectActivity: setSelectedActivityId,
  onClearDate,
  loggedIds: currentLoggedIds,
  scheduledIds: currentScheduledIds,
  skippedIds: currentSkippedIds,
  notice,
  onToggleLog,
  onSkip
}) {
  const navigate = useNavigate();
  const activityListRef = useRef(null);
  const [overflowState, setOverflowState] = useState({ activities: false, inlineActivities: false });

  // Measure actual content overflow so the expand buttons only render when needed
  useEffect(() => {
    let cancelled = false;
    const measureOverflow = () => {
      if (cancelled) return;
      const next = {
        activities: !selectedDateStr && !isMobileViewport && isElementOverflowing(activityListRef.current),
        inlineActivities: Boolean(selectedDateStr) && !isMobileViewport && (inlineLoggingExpanded || isElementOverflowing(activityListRef.current))
      };
      setOverflowState(prev => (
        prev.activities === next.activities && prev.inlineActivities === next.inlineActivities
      ) ? prev : next);
    };

    queueMicrotask(measureOverflow);
    window.addEventListener('resize', measureOverflow);

    let observer;
    if (typeof ResizeObserver !== 'undefined' && activityListRef.current) {
      observer = new ResizeObserver(measureOverflow);
      observer.observe(activityListRef.current);
    }

    return () => {
      cancelled = true;
      window.removeEventListener('resize', measureOverflow);
      if (observer) observer.disconnect();
    };
  }, [activities, selectedDateStr, activitiesExpanded, inlineLoggingExpanded, isMobileViewport, activitiesLoading]);

  const activitiesToShow = activitiesExpanded || !isMobileViewport ? activities : activities.slice(0, 3);
  const showActivitiesBtn = Boolean(selectedDateStr) || activitiesExpanded || (isMobileViewport ? activities.length > 3 : overflowState.activities);
  const isInlineExpanded = Boolean(selectedDateStr) && inlineLoggingExpanded;
  const plan = planForDay(activities, { scheduledIds: currentScheduledIds, loggedIds: currentLoggedIds, skippedIds: currentSkippedIds });

  const renderSkip = (target) => target.due && !target.done && (
    <button
      type="button"
      className="due-skip-btn"
      aria-label={target.skipped ? `Undo skipping ${target.name}` : `Skip ${target.name}`}
      onClick={() => onSkip(target.id, !target.skipped)}
    >
      {target.skipped ? 'Undo' : 'Skip'}
    </button>
  );

  const renderPill = (target, name, color, colors) => {
    const isPending = target.due && !target.skipped;
    return (
      <div key={target.id} className={`due-row ${target.due ? 'due' : ''}`}>
        <button
          type="button"
          aria-pressed={target.done}
          className={`pill ${target.done ? 'selected' : ''} ${!target.done && isPending ? 'scheduled-pending' : ''}`}
          data-id={target.id}
          data-date={selectedDateStr}
          data-scheduled={isPending ? 'true' : undefined}
          title={isPending ? 'Scheduled for this date' : undefined}
          onClick={(e) => {
            e.stopPropagation();
            onToggleLog(target.id, target.subActivityId ? target.activityId : null);
          }}
          style={{
            cursor: 'pointer',
            borderColor: target.done ? color : colors.border,
            backgroundColor: target.done ? colors.fill : 'var(--bg-primary)',
            color: target.done ? color : 'var(--text-primary)'
          }}
        >
          {name}{target.skipped && ' (skipped)'}
        </button>
        {renderSkip(target)}
      </div>
    );
  };

  const renderGroup = ({ activity, self, subs }) => {
    if (subs.length === 0) {
      return (
        <div key={activity.id} className="activity-group">
          <div className="pills-container">
            {renderPill(self, activity.name, 'var(--accent-primary)', {
              border: 'var(--border-color)',
              fill: 'rgba(var(--accent-primary-rgb, 88, 166, 255), 0.14)'
            })}
          </div>
        </div>
      );
    }

    const isFiltered = selectedActivityId === activity.id;
    return (
      <div key={activity.id} className="activity-group">
        <div className="due-row">
          <h4 className="activity-group-title">
            <button
              type="button"
              className="activity-group-title-btn"
              aria-pressed={isFiltered}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedActivityId(prev => prev === activity.id ? null : activity.id);
              }}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
              title={isFiltered ? "Click to clear calendar filter" : "Click to filter calendar for this activity"}
            >
              <span>{activity.name}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                {self.due && (
                  <span className="scheduled-pill-badge">{self.skipped ? 'Skipped' : 'Scheduled'}</span>
                )}
                {isFiltered && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--accent-primary)', fontWeight: 'normal' }}>filtered</span>
                )}
              </span>
            </button>
          </h4>
          {renderSkip(self)}
        </div>
        <div className="pills-container">
          {subs.map(sub => {
            const color = sub.color || 'var(--accent-primary)';
            return renderPill({ ...sub, name: `${activity.name} — ${sub.name}` }, sub.name, color, { border: `${color}55`, fill: `${color}25` });
          })}
        </div>
      </div>
    );
  };

  return (
    <section 
      className={`activities-component ${selectedDateStr ? 'inline-logging-open' : ''} ${isInlineExpanded ? 'expanded' : ''}`} 
      onClick={(e) => {
        if (e.target.closest('.show-all-btn, .activity-item, .pill, .activity-group-title, .inline-logging-interface, button')) return;
        navigate('/activities');
      }}
      style={{ cursor: selectedDateStr ? 'default' : 'pointer' }}
    >
      <div className="section-header">
        <h2><button type="button" className="section-title-link" onClick={(e) => { e.stopPropagation(); navigate('/activities'); }}>Activities</button></h2>
        {showActivitiesBtn && (
          <button 
            className={`show-all-btn ${!selectedDateStr && activitiesExpanded ? 'expanded' : ''}`} 
            id="activities-show-all" 
            title={selectedDateStr ? "Show all activities" : (activitiesExpanded ? 'Collapse' : 'Show all')}
            aria-label={selectedDateStr ? "Show all activities" : (activitiesExpanded ? 'Collapse' : 'Show all')}
            onClick={(e) => {
              e.stopPropagation();
              if (selectedDateStr) {
                onClearDate();
                setInlineLoggingExpanded(false);
              } else {
                setActivitiesExpanded(!activitiesExpanded);
              }
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M8 10L4 6h8l-4 4z" fill="currentColor"/>
            </svg>
          </button>
        )}
      </div>
      {notice}
      <div ref={activityListRef} id="activity-list" className={`activity-list ${selectedDateStr ? 'inline-logging-active' : ''} ${(selectedDateStr ? isInlineExpanded : activitiesExpanded) ? 'expanded' : ''}`}>
        {selectedDateStr ? (
          activitiesLoading ? (
            <p style={{ padding: '0 1rem', opacity: 0.7 }}>Loading activities...</p>
          ) : (
            <div className="inline-logging-interface">
              <div className="inline-logging-header">
                <h3>{dateLabel}</h3>
                {overflowState.inlineActivities && (
                  <button
                    type="button"
                    className="inline-logging-expand-btn"
                    aria-label={isInlineExpanded ? 'Collapse events' : 'Show all events'}
                    onClick={(e) => {
                      e.stopPropagation();
                      setInlineLoggingExpanded(prev => !prev);
                    }}
                  >
                    {isInlineExpanded ? 'Collapse' : 'Show all events'}
                  </button>
                )}
              </div>
              {activities.length > 0 && <p className="plan-summary" role="status">{planSummary(plan)}</p>}
              <div className="inline-activities-container">
                {activities.length === 0 && (
                  <p style={{ padding: '0 0.5rem', opacity: 0.7 }}>No activities yet.</p>
                )}
                {plan.dueGroups.map(renderGroup)}
                {plan.dueGroups.length > 0 && plan.otherGroups.length > 0 && <h4 className="plan-divider">Not due</h4>}
                {plan.otherGroups.map(renderGroup)}
              </div>
            </div>
          )
        ) : (
          activitiesLoading ? (
            <p style={{ padding: '0 1rem', opacity: 0.7 }}>Loading activities...</p>
          ) : activities.length === 0 ? (
            <p style={{ padding: '0 1rem', opacity: 0.7 }}>No activities yet.</p>
          ) : (
            <ul className="activity-items-ul" style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {activitiesToShow.map(activity => {
                const isSelected = selectedActivityId === activity.id;
                const subCount = activity.subActivities ? activity.subActivities.length : 0;
                return (
                  <li 
                    key={activity.id} 
                    className={`activity-item ${isSelected ? 'selected' : ''}`} 
                    data-id={activity.id}
                  >
                    <button
                      type="button"
                      className="activity-main"
                      aria-pressed={isSelected}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedActivityId(prev => prev === activity.id ? null : activity.id);
                      }}
                      title={isSelected ? "Click to clear calendar filter" : "Click to filter calendar for this activity"}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
                    >
                      <span>{activity.name}</span>
                      {isSelected ? (
                        <span style={{ fontSize: '0.75rem', color: 'var(--accent-primary)', fontWeight: 'normal' }}>filtered</span>
                      ) : subCount > 0 ? (
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          {subCount} sub{subCount > 1 ? 's' : ''}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )
        )}
      </div>
    </section>
  );
}
