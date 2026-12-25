import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isElementOverflowing } from '../../utils/dom';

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
  onToggleLog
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
              <div className="inline-activities-container">
                {activities.length === 0 ? (
                  <p style={{ padding: '0 0.5rem', opacity: 0.7 }}>No activities yet.</p>
                ) : (
                  activities.map(activity => {
                    const hasSubs = activity.subActivities && activity.subActivities.length > 0;
                    const isParentScheduled = currentScheduledIds.has(activity.id) && !currentSkippedIds.has(activity.id);

                    if (hasSubs) {
                      return (
                        <div key={activity.id} className="activity-group">
                          <h4 className="activity-group-title">
                            <button
                              type="button"
                              className="activity-group-title-btn"
                              aria-pressed={selectedActivityId === activity.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedActivityId(prev => prev === activity.id ? null : activity.id);
                              }}
                              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
                              title={selectedActivityId === activity.id ? "Click to clear calendar filter" : "Click to filter calendar for this activity"}
                            >
                            <span>{activity.name}</span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                              {isParentScheduled && (
                                <span className="scheduled-pill-badge">Scheduled</span>
                              )}
                              {selectedActivityId === activity.id && (
                                <span style={{ fontSize: '0.75rem', color: 'var(--accent-primary)', fontWeight: 'normal' }}>filtered</span>
                              )}
                            </span>
                            </button>
                          </h4>
                          <div className="pills-container">
                            {activity.subActivities.map(sub => {
                              const isSelected = currentLoggedIds.has(sub.id);
                              const isSubScheduled = currentScheduledIds.has(sub.id) && !currentSkippedIds.has(sub.id);
                              const color = sub.color || 'var(--accent-primary)';
                              return (
                                <button
                                  type="button"
                                  key={sub.id}
                                  aria-pressed={isSelected}
                                  className={`pill ${isSelected ? 'selected' : ''} ${!isSelected && isSubScheduled ? 'scheduled-pending' : ''}`}
                                  data-id={sub.id}
                                  data-date={selectedDateStr}
                                  data-scheduled={isSubScheduled ? 'true' : undefined}
                                  title={isSubScheduled ? 'Scheduled for this date' : undefined}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleLog(sub.id);
                                  }}
                                  style={{
                                    cursor: 'pointer',
                                    borderColor: isSelected ? color : `${color}55`,
                                    backgroundColor: isSelected ? `${color}25` : 'var(--bg-primary)',
                                    color: isSelected ? color : 'var(--text-primary)'
                                  }}
                                >
                                  {sub.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }

                    const isSelected = currentLoggedIds.has(activity.id);
                    const color = 'var(--accent-primary)';
                    return (
                      <div key={activity.id} className="activity-group">
                        <div className="pills-container">
                          <button
                            type="button"
                            key={activity.id}
                            aria-pressed={isSelected}
                            className={`pill ${isSelected ? 'selected' : ''} ${!isSelected && isParentScheduled ? 'scheduled-pending' : ''}`}
                            data-id={activity.id}
                            data-date={selectedDateStr}
                            data-scheduled={isParentScheduled ? 'true' : undefined}
                            title={isParentScheduled ? 'Scheduled for this date' : undefined}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleLog(activity.id);
                            }}
                            style={{
                              cursor: 'pointer',
                              borderColor: isSelected ? color : 'var(--border-color)',
                              backgroundColor: isSelected ? 'rgba(var(--accent-primary-rgb, 88, 166, 255), 0.14)' : 'var(--bg-primary)',
                              color: isSelected ? color : 'var(--text-primary)'
                            }}
                          >
                            {activity.name}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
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
