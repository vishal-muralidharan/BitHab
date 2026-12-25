import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useActivities } from '../context/ActivityContext';
import { useFeatureFlags } from '../context/FeatureFlagContext';
import { useSchedule } from '../context/ScheduleContext';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { useOpenedItem } from '../hooks/useOpenedItem';
import { NotLoadedError } from '../hooks/useReadStatus';
import { logError } from '../utils/reportError';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import ArchivedActivities from '../components/schedule/ArchivedActivities';
import { withoutPlans } from '../utils/schedule';

// A button that keeps the look of the text it replaced
const bareButton = { background: 'none', border: 'none', padding: 0, color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer' };

export default function Activities() {
  const { isEnabled } = useFeatureFlags();
  const [newActivityName, setNewActivityName] = useState('');
  const { 
    activities: allActivities,
    activeActivities: activities,
    status,
    loading, 
    addActivity, 
    editActivity, 
    deleteActivity,
    archiveActivity,
    restoreActivity,
    addSubActivity,
    editSubActivity,
    deleteSubActivity
  } = useActivities();
  const schedule = useSchedule();
  const { run, error: actionError, clearError } = useAsyncAction();
  const navigate = useNavigate();

  // Remove the deleted ids from schedules, logs, skipped days and patterns. A cleanup failure must not undo the delete.
  // Deleting also cleans the schedule up, so neither happens while the schedule is unread
  const deleteWithSchedule = (remove) => (
    schedule?.status && schedule.status !== 'ready' ? Promise.reject(new NotLoadedError()) : remove()
  );

  // Two saves: the activity, then its schedule. When the second one fails the archived row offers to do it again
  const removePlans = (activity) => run(
    () => schedule?.removePlans(activity),
    `Could not remove the schedule of "${activity.name}". Try again below.`
  );

  const requestArchive = (activity) => {
    setRestoredName('');
    setConfirmDialog({
      title: 'Archive activity',
      confirmLabel: 'Archive',
      message: `Archive "${activity.name}"? Its logs and history stay. Its schedule, with every coming day that is not logged, is removed for good, also when you restore it.`,
      onConfirm: async () => {
        const archived = await run(() => deleteWithSchedule(() => archiveActivity(activity.id)), 'Could not archive the activity. Please try again.');
        setConfirmDialog(null);
        if (archived) await removePlans(activity);
      }
    });
  };

  const handleRestore = async (activity) => {
    setRestoredName('');
    // First what archiving may have left, so that the old schedule never comes back
    if (!(await removePlans(activity))) return;
    const restored = await run(() => restoreActivity(activity.id), 'Could not restore the activity. Please try again.');
    if (restored) setRestoredName(activity.name);
  };

  const purgeSchedule = async (ids) => {
    if (!schedule || typeof schedule.purgeTargets !== 'function') return;
    try {
      await schedule.purgeTargets(ids);
    } catch (error) {
      logError('Failed to clean up schedule data:', error);
    }
  };

  const [expandedActivities, setExpandedActivities] = useState(new Set());
  const [subActivityInputs, setSubActivityInputs] = useState({});
  const [subActivityColors, setSubActivityColors] = useState({});

  // Modals state
  const [editingActivity, setEditingActivity] = useState(null);
  const [editActivityNameVal, setEditActivityNameVal] = useState('');

  const [editingSubActivity, setEditingSubActivity] = useState(null);
  const [editSubActivityNameVal, setEditSubActivityNameVal] = useState('');
  const [editSubActivityColorVal, setEditSubActivityColorVal] = useState('#3B82F6');

  const [confirmDialog, setConfirmDialog] = useState(null);
  const [restoredName, setRestoredName] = useState('');

  // From a search result
  useOpenedItem(status === 'ready', ({ id }) => setExpandedActivities(prev => new Set(prev).add(id)));

  const toggleExpand = (id) => {
    setExpandedActivities(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleAddActivity = async () => {
    if (!newActivityName.trim()) return;
    const saved = await run(() => addActivity(newActivityName.trim()), 'Could not add activity. Please try again.');
    if (saved) setNewActivityName('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleAddActivity();
    }
  };

  const handleAddSubActivity = async (activityId) => {
    const text = (subActivityInputs[activityId] || '').trim();
    if (!text) return;
    const color = subActivityColors[activityId] || '#3B82F6';
    const saved = await run(() => addSubActivity(activityId, text, color), 'Could not add sub-activity. Please try again.');
    if (saved) setSubActivityInputs(prev => ({ ...prev, [activityId]: '' }));
  };

  const openEditActivityModal = (activity) => {
    setEditingActivity(activity);
    setEditActivityNameVal(activity.name);
  };

  const saveEditedActivity = async () => {
    if (!editingActivity || !editActivityNameVal.trim()) return;
    const saved = await run(
      () => editActivity(editingActivity.id, editActivityNameVal.trim()),
      'Could not save the activity. Please try again.'
    );
    if (saved) setEditingActivity(null);
  };

  const openEditSubActivityModal = (activityId, subActivity) => {
    setEditingSubActivity({ activityId, sub: subActivity });
    setEditSubActivityNameVal(subActivity.name);
    setEditSubActivityColorVal(subActivity.color || '#3B82F6');
  };

  const saveEditedSubActivity = async () => {
    if (!editingSubActivity || !editSubActivityNameVal.trim()) return;
    const saved = await run(
      () => editSubActivity(
        editingSubActivity.activityId,
        editingSubActivity.sub.id,
        editSubActivityNameVal.trim(),
        editSubActivityColorVal
      ),
      'Could not save the sub-activity. Please try again.'
    );
    if (saved) setEditingSubActivity(null);
  };

  const requestDeleteActivity = (activity) => {
    setConfirmDialog({
      message: `Are you sure you want to delete "${activity.name}"?`,
      onConfirm: async () => {
        const deleted = await run(() => deleteWithSchedule(() => deleteActivity(activity.id)), 'Could not delete activity. Please try again.');
        if (deleted) await purgeSchedule([activity.id, ...(activity.subActivities || []).map(sub => sub.id)]);
        setConfirmDialog(null);
      }
    });
  };

  const requestDeleteSubActivity = (activityId, subActivity) => {
    setConfirmDialog({
      message: `Are you sure you want to delete "${subActivity.name}"?`,
      onConfirm: async () => {
        const deleted = await run(() => deleteWithSchedule(() => deleteSubActivity(activityId, subActivity.id)), 'Could not delete sub-activity. Please try again.');
        if (deleted) await purgeSchedule([subActivity.id]);
        setConfirmDialog(null);
      }
    });
  };

  return (
    <>
      <div className="management-column">
        <div className="page-header">
          <h1>Activities</h1>
          <div className="page-header-actions">
            {isEnabled('history') && (
              <button className="schedule-link-btn" onClick={() => navigate('/history')}>
                <i className="fas fa-fire" aria-hidden="true"></i> Streaks and History
              </button>
            )}
            {isEnabled('scheduleActivities') && (
              <button id="open-schedule-btn" className="schedule-link-btn" onClick={() => navigate('/schedule-activities')}>
                <i className="fas fa-calendar-check"></i> Schedule Activities
              </button>
            )}
          </div>
        </div>

        {actionError && (
          <div className="lists-error-alert" role="alert">
            <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
            <span>{actionError}</span>
            <button
              type="button"
              className="lists-error-dismiss"
              aria-label="Dismiss error"
              onClick={clearError}
            >
              <i className="fas fa-times" aria-hidden="true"></i>
            </button>
          </div>
        )}

        {restoredName && (
          <p className="restored-note" role="status">
            &quot;{restoredName}&quot; is back, without its old schedule. {isEnabled('scheduleActivities') && <Link to="/schedule-activities">Set a new one</Link>}
          </p>
        )}

        <div className="add-item-form">
          <input 
            type="text" 
            id="add-activity-input" 
            className="add-input" 
            placeholder="Add new activity" 
            value={newActivityName}
            onChange={(e) => setNewActivityName(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <button 
            id="add-activity-btn" 
            className="add-btn" 
            aria-label="Add activity"
            onClick={handleAddActivity}
            disabled={!newActivityName.trim()}
          >
            <i className="fas fa-plus icon-only" aria-hidden="true"></i>
          </button>
        </div>

        <ul id="activity-list" className="activity-list">
          {loading ? (
            <li style={{ padding: '1rem', textAlign: 'center', opacity: 0.7 }}>Loading activities...</li>
          ) : activities.length === 0 ? (
            <p style={{ padding: '0 1rem', opacity: 0.7 }}>Add a main activity to begin.</p>
          ) : (
            activities.map(activity => {
              const isExpanded = expandedActivities.has(activity.id);
              const hasSubActivities = activity.subActivities && activity.subActivities.length > 0;

              return (
                <li key={activity.id} className={`activity-item ${isExpanded ? 'expanded' : ''}`} data-id={activity.id}>
                  <div className="activity-main" onClick={() => toggleExpand(activity.id)} style={{ cursor: 'pointer' }}>
                    {/* The row handles the click, so Enter or Space on this button expands it too */}
                    <button type="button" aria-expanded={isExpanded} style={{ ...bareButton, display: 'flex', alignItems: 'center', gap: '0.5em', flex: 1 }}>
                      <span style={{ fontSize: '0.8rem', userSelect: 'none' }} aria-hidden="true">{isExpanded ? '▼' : '►'}</span>
                      <span className="activity-name">{activity.name}</span>
                    </button>
                    <div className="activity-actions" onClick={e => e.stopPropagation()}>
                      <button 
                        className="edit-btn edit-activity-btn" 
                        aria-label="Edit activity"
                        onClick={() => openEditActivityModal(activity)}
                      >
                        <i className="fas fa-pen" aria-hidden="true"></i>
                      </button>
                      <button
                        className="edit-btn archive-btn"
                        aria-label="Archive activity"
                        title="Archive"
                        onClick={() => requestArchive(activity)}
                      >
                        <i className="fas fa-archive" aria-hidden="true"></i>
                      </button>
                      <button 
                        className="remove-btn delete-btn" 
                        aria-label="Delete activity"
                        onClick={() => requestDeleteActivity(activity)}
                      >
                        <i className="fas fa-trash" aria-hidden="true"></i>
                      </button>
                    </div>
                  </div>

                  {hasSubActivities && (
                    <ul className="sub-activity-list">
                      {activity.subActivities.map(sub => (
                        <li key={sub.id} className="sub-activity-item" data-id={sub.id}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5em', flex: 1 }}>
                            <span className="color-dot" style={{ backgroundColor: sub.color || 'var(--primary-color)' }}></span>
                            <span>{sub.name}</span>
                          </div>
                          <div className="activity-actions">
                            <button 
                              className="edit-btn edit-sub-btn" 
                              aria-label="Edit sub-activity"
                              onClick={() => openEditSubActivityModal(activity.id, sub)}
                            >
                              <i className="fas fa-pen" aria-hidden="true"></i>
                            </button>
                            <button 
                              className="remove-btn delete-btn" 
                              aria-label="Delete sub-activity"
                              onClick={() => requestDeleteSubActivity(activity.id, sub)}
                            >
                              <i className="fas fa-trash" aria-hidden="true"></i>
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  {isExpanded && (
                    <div className="sub-add-row" onClick={e => e.stopPropagation()}>
                      <input 
                        type="color" 
                        className="sub-activity-color-picker" 
                        value={subActivityColors[activity.id] || '#3B82F6'}
                        onChange={(e) => setSubActivityColors(prev => ({ ...prev, [activity.id]: e.target.value }))}
                      />
                      <input 
                        type="text" 
                        className="add-input sub-activity-input" 
                        placeholder="Add sub-activity"
                        value={subActivityInputs[activity.id] || ''}
                        onChange={(e) => setSubActivityInputs(prev => ({ ...prev, [activity.id]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleAddSubActivity(activity.id);
                        }}
                      />
                      <button 
                        className="add-btn sub-add-btn" 
                        aria-label="Add sub-activity"
                        onClick={() => handleAddSubActivity(activity.id)}
                      >
                        &#10148;
                      </button>
                    </div>
                  )}
                </li>
              );
            })
          )}
        </ul>

        <ArchivedActivities
          activities={allActivities.filter(activity => activity.archivedAt)}
          hasSchedule={(activity) => schedule?.status === 'ready' && Boolean(withoutPlans(activity, schedule))}
          onRemoveSchedule={removePlans}
          onRestore={handleRestore}
          onDelete={requestDeleteActivity}
        />
      </div>

      {/* Edit Activity Modal */}
      {editingActivity && (
        <Modal title="Edit Activity" onClose={() => setEditingActivity(null)}>
          <div className="custom-modal-body">
            <div className="edit-form">
              <label htmlFor="edit-activity-name">Activity Name:</label>
              <input 
                type="text" 
                id="edit-activity-name" 
                placeholder="Activity name"
                value={editActivityNameVal}
                onChange={e => setEditActivityNameVal(e.target.value)}
                autoFocus
              />
              <div className="modal-buttons">
                <button id="save-activity-edit" className="btn-confirm" onClick={saveEditedActivity}>Save</button>
                <button id="cancel-activity-edit" className="btn-cancel" onClick={() => setEditingActivity(null)}>Cancel</button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Edit Sub-Activity Modal */}
      {editingSubActivity && (
        <Modal title="Edit Sub-Activity" onClose={() => setEditingSubActivity(null)}>
          <div className="custom-modal-body">
            <div className="edit-form">
              <label htmlFor="edit-subactivity-name">Sub-Activity Name:</label>
              <input 
                type="text" 
                id="edit-subactivity-name" 
                placeholder="Sub-activity name"
                value={editSubActivityNameVal}
                onChange={e => setEditSubActivityNameVal(e.target.value)}
                autoFocus
              />
              <label htmlFor="edit-subactivity-color">Color:</label>
              <input 
                type="color" 
                id="edit-subactivity-color" 
                value={editSubActivityColorVal}
                onChange={e => setEditSubActivityColorVal(e.target.value)}
              />
              <div className="modal-buttons">
                <button id="save-subactivity-edit" className="btn-confirm" onClick={saveEditedSubActivity}>Save</button>
                <button id="cancel-subactivity-edit" className="btn-cancel" onClick={() => setEditingSubActivity(null)}>Cancel</button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(confirmDialog)}
        title={confirmDialog?.title || 'Confirm'}
        message={confirmDialog?.message}
        confirmLabel={confirmDialog?.confirmLabel || 'Yes'}
        cancelLabel={confirmDialog?.confirmLabel ? 'Cancel' : 'No'}
        onConfirm={confirmDialog?.onConfirm}
        onCancel={() => setConfirmDialog(null)}
        isDanger
      />
    </>
  );
}
