import { useRef, useState } from 'react';
import { useGoals } from '../context/GoalContext';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { useOpenedItem } from '../hooks/useOpenedItem';
import { useToday } from '../hooks/useToday';
import { parseLocalDateStr } from '../utils/date';
import { sortByTargetDate } from '../utils/goals';
import { createId } from '../utils/id';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import GoalDueLabel from '../components/common/GoalDueLabel';

// A button that keeps the look of the text it replaced
const bareButton = { background: 'none', border: 'none', padding: 0, color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer' };

export default function Goals() {
  const [newGoalName, setNewGoalName] = useState('');
  const [completedSectionExpanded, setCompletedSectionExpanded] = useState(true);
  const [expandedGoals, setExpandedGoals] = useState(new Set());
  const [subgoalInputs, setSubgoalInputs] = useState({});

  // Modals state
  const [editingGoal, setEditingGoal] = useState(null);
  const [editGoalNameVal, setEditGoalNameVal] = useState('');
  const [editDateVal, setEditDateVal] = useState('');
  const [editDateError, setEditDateError] = useState('');
  const editDateRef = useRef(null);
  const [editSubgoalsVal, setEditSubgoalsVal] = useState([]);
  const [editNewSubgoalInput, setEditNewSubgoalInput] = useState('');

  const [confirmDialog, setConfirmDialog] = useState(null);

  const { 
    status,
    goals, 
    loading, 
    addGoal, 
    toggleGoal, 
    editGoal, 
    deleteGoal, 
    addSubgoal, 
    toggleSubgoal, 
    deleteSubgoal 
  } = useGoals();

  const { run, error: actionError, clearError } = useAsyncAction();

  const today = useToday();

  // From a search result
  useOpenedItem(status === 'ready', ({ id }) => {
    setCompletedSectionExpanded(true);
    setExpandedGoals(prev => new Set(prev).add(id));
  });

  const activeGoals = sortByTargetDate(goals.filter(g => !g.completed));
  const completedGoals = goals.filter(g => g.completed);

  const handleAddGoal = async () => {
    if (!newGoalName.trim()) return;
    const saved = await run(() => addGoal(newGoalName.trim()), 'Could not add goal. Please try again.');
    if (saved) setNewGoalName('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleAddGoal();
    }
  };

  const toggleGoalExpanded = (goalId) => {
    setExpandedGoals(prev => {
      const next = new Set(prev);
      if (next.has(goalId)) {
        next.delete(goalId);
      } else {
        next.add(goalId);
      }
      return next;
    });
  };

  const handleAddSubgoal = async (goalId) => {
    const text = (subgoalInputs[goalId] || '').trim();
    if (!text) return;
    const saved = await run(() => addSubgoal(goalId, text), 'Could not add subgoal. Please try again.');
    if (saved) setSubgoalInputs(prev => ({ ...prev, [goalId]: '' }));
  };

  const openEditModal = (goal) => {
    setEditingGoal(goal);
    setEditGoalNameVal(goal.name || goal.title || '');
    setEditDateVal(goal.targetDate || '');
    setEditDateError('');
    setEditSubgoalsVal(goal.subgoals ? [...goal.subgoals] : []);
    setEditNewSubgoalInput('');
  };

  const handleSaveGoalEdit = async () => {
    if (!editingGoal || !editGoalNameVal.trim()) return;
    // A half-typed date reads as empty, which would remove the stored one
    if (editDateRef.current?.validity?.badInput || (editDateVal && !parseLocalDateStr(editDateVal))) {
      setEditDateError('Enter a full date, or remove it.');
      return;
    }
    const saved = await run(
      () => editGoal(editingGoal.id, editGoalNameVal.trim(), editSubgoalsVal, editDateVal),
      'Could not save the goal. Please try again.'
    );
    if (saved) setEditingGoal(null);
  };

  const addSubgoalInModal = () => {
    if (!editNewSubgoalInput.trim()) return;
    const newSub = {
      id: createId('sub_'),
      name: editNewSubgoalInput.trim(),
      completed: false,
      createdAt: Date.now()
    };
    setEditSubgoalsVal(prev => [...prev, newSub]);
    setEditNewSubgoalInput('');
  };

  const removeSubgoalInModal = (subId) => {
    setEditSubgoalsVal(prev => prev.filter(s => s.id !== subId));
  };

  const requestDeleteGoal = (goal) => {
    setConfirmDialog({
      message: `Are you sure you want to delete "${goal.name || goal.title}"?`,
      onConfirm: async () => {
        await run(() => deleteGoal(goal.id), 'Could not delete goal. Please try again.');
        setConfirmDialog(null);
      }
    });
  };

  const requestDeleteSubgoal = (goalId, subgoal) => {
    setConfirmDialog({
      message: `Are you sure you want to delete "${subgoal.name}"?`,
      onConfirm: async () => {
        await run(() => deleteSubgoal(goalId, subgoal.id), 'Could not delete subgoal. Please try again.');
        setConfirmDialog(null);
      }
    });
  };

  const renderGoalItem = (goal) => {
    const isExpanded = expandedGoals.has(goal.id);
    const hasSubgoals = goal.subgoals && goal.subgoals.length > 0;
    const goalTitle = goal.name || goal.title || 'Unnamed Goal';

    return (
      <li 
        key={goal.id} 
        className={`goal-item ${goal.completed ? 'completed' : ''}`}
        data-id={goal.id}
      >
        <div className="goal-main">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5em', flex: 1 }}>
            <button 
              type="button"
              className="goal-caret" 
              style={{ ...bareButton, userSelect: 'none', padding: '0.25rem' }}
              aria-label={`Subgoals of ${goalTitle}`}
              aria-expanded={isExpanded}
              onClick={() => toggleGoalExpanded(goal.id)}
            >
              {isExpanded ? '▼' : '►'}
            </button>
            <input 
              type="checkbox"
              checked={goal.completed}
              onChange={() => run(() => toggleGoal(goal.id), 'Could not update goal. Please try again.')}
              style={{ cursor: 'pointer', width: '16px', height: '16px' }}
              aria-label="Toggle goal complete"
            />
            <span 
              className="goal-name-text" 
              style={{ 
                cursor: 'pointer', 
                flex: 1, 
                textDecoration: goal.completed ? 'line-through' : 'none',
                color: goal.completed ? 'var(--text-secondary)' : 'var(--text-primary)'
              }}
              onClick={() => toggleGoalExpanded(goal.id)}
            >
              {goalTitle}
            </span>
            <GoalDueLabel goal={goal} today={today} />
          </div>
          <div className="activity-actions">
            <button 
              className="edit-btn edit-goal-btn" 
              aria-label="Edit goal"
              onClick={() => openEditModal(goal)}
            >
              <i className="fas fa-pen" aria-hidden="true"></i>
            </button>
            <button 
              className="remove-btn delete-btn" 
              aria-label="Delete goal"
              onClick={() => requestDeleteGoal(goal)}
            >
              <i className="fas fa-trash" aria-hidden="true"></i>
            </button>
          </div>
        </div>

        {isExpanded && hasSubgoals && (
          <ul className="sub-goal-list">
            {goal.subgoals.map(sg => (
              <li key={sg.id} data-id={sg.id} className={`sub-goal-item ${sg.completed ? 'completed' : ''}`}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5em', flex: 1 }}>
                  <input 
                    type="checkbox"
                    checked={sg.completed}
                    onChange={() => run(() => toggleSubgoal(goal.id, sg.id), 'Could not update subgoal. Please try again.')}
                    aria-label={sg.name}
                    style={{ cursor: 'pointer' }}
                  />
                  <span className={sg.completed ? 'completed-text' : ''} style={{ textDecoration: sg.completed ? 'line-through' : 'none' }}>
                    {sg.name}
                  </span>
                </div>
                <div className="activity-actions">
                  <button 
                    className="remove-btn delete-subgoal-btn" 
                    aria-label="Delete subgoal"
                    onClick={() => requestDeleteSubgoal(goal.id, sg)}
                  >
                    <i className="fas fa-trash" aria-hidden="true"></i>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {isExpanded && (
          <div className="sub-add-row">
            <input 
              type="text" 
              className="add-subgoal-input" 
              placeholder="Add subgoal"
              value={subgoalInputs[goal.id] || ''}
              onChange={e => setSubgoalInputs(prev => ({ ...prev, [goal.id]: e.target.value }))}
              onKeyDown={e => {
                if (e.key === 'Enter') handleAddSubgoal(goal.id);
              }}
            />
            <button 
              className="add-btn sub-add-btn add-subgoal-btn" 
              aria-label="Add subgoal"
              onClick={() => handleAddSubgoal(goal.id)}
            >
              &#10148;
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <>
      <div className="management-column">
        <div className="page-header">
          <h1>Goals</h1>
          <p className="page-subtitle">Set, track, and complete your goals</p>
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

        <div className="add-item-form">
          <input 
            type="text" 
            id="add-goal-input" 
            className="add-input" 
            placeholder="Add new goal"
            value={newGoalName}
            onChange={e => setNewGoalName(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <button 
            id="add-goal-btn" 
            className="add-btn" 
            aria-label="Add goal"
            onClick={handleAddGoal}
            disabled={!newGoalName.trim()}
          >
            <i className="fas fa-plus icon-only" aria-hidden="true"></i>
          </button>
        </div>

        <ul id="goal-list" className="goal-list">
          {loading ? (
            <li style={{ padding: '1rem', textAlign: 'center', opacity: 0.7 }}>Loading goals...</li>
          ) : activeGoals.length === 0 && completedGoals.length === 0 ? (
            <p style={{ padding: '0 1rem', opacity: 0.7 }}>Add a goal to get started.</p>
          ) : activeGoals.length === 0 ? (
            <p style={{ padding: '0 1rem', opacity: 0.7 }}>All goals completed! 🎉</p>
          ) : (
            activeGoals.map(renderGoalItem)
          )}
        </ul>

        {completedGoals.length > 0 && (
          <div id="completed-goals-section" className="completed-goals-section" style={{ marginTop: '2rem' }}>
            <button 
              id="toggle-completed-goals" 
              className="toggle-completed-btn"
              style={{ display: 'flex' }}
              aria-expanded={completedSectionExpanded}
              onClick={() => setCompletedSectionExpanded(!completedSectionExpanded)}
            >
              <span className="toggle-icon" aria-hidden="true">{completedSectionExpanded ? '▲' : '▼'}</span>
              <span className="completed-goals-text">Completed Goals ({completedGoals.length})</span>
            </button>
            {completedSectionExpanded && (
              <ul id="completed-goal-list" className="goal-list expanded">
                {completedGoals.map(renderGoalItem)}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Edit Goal Modal */}
      {editingGoal && (
        <Modal title="Edit Goal" onClose={() => setEditingGoal(null)}>
          <div className="custom-modal-body">
            <div className="edit-form">
              <label htmlFor="edit-goal-name">Goal Name:</label>
              <input 
                type="text" 
                id="edit-goal-name" 
                placeholder="Goal name"
                value={editGoalNameVal}
                onChange={e => setEditGoalNameVal(e.target.value)}
                autoFocus
              />

              <div>
                <label htmlFor="edit-goal-date">Target date (optional):</label>
                <div className="goal-date-row">
                  <input
                    type="date"
                    id="edit-goal-date"
                    className="datetime-input"
                    ref={editDateRef}
                    value={editDateVal}
                    onChange={e => {
                      setEditDateVal(e.target.value);
                      setEditDateError('');
                    }}
                    aria-invalid={Boolean(editDateError)}
                    aria-describedby={editDateError ? 'edit-goal-date-error' : undefined}
                  />
                  <button
                    type="button"
                    className="btn-cancel"
                    onClick={() => {
                      // Also clears a half-typed date, which is not in the state
                      if (editDateRef.current) editDateRef.current.value = '';
                      setEditDateVal('');
                      setEditDateError('');
                    }}
                  >
                    Remove date
                  </button>
                </div>
                {editDateError && (
                  <div id="edit-goal-date-error" className="form-error" role="alert">
                    <i className="fas fa-exclamation-circle" aria-hidden="true"></i>
                    <span>{editDateError}</span>
                  </div>
                )}
              </div>

              <label>Subgoals:</label>
              <div id="edit-subgoal-list" className="subgoal-list" style={{ maxHeight: '35vh', overflow: 'auto', padding: '0.25rem' }}>
                {editSubgoalsVal.map(sg => (
                  <div key={sg.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-color)' }}>
                    <span>{sg.name}</span>
                    <button 
                      onClick={() => removeSubgoalInModal(sg.id)}
                      type="button"
                      aria-label={`Delete subgoal ${sg.name}`}
                      className="subgoal-remove"
                    >
                      <i className="fas fa-trash"></i>
                    </button>
                  </div>
                ))}
              </div>

              <div className="sub-add-row" style={{ marginTop: '10px' }}>
                <input 
                  type="text" 
                  id="edit-add-subgoal-input" 
                  className="add-subgoal-input" 
                  placeholder="Add subgoal"
                  value={editNewSubgoalInput}
                  onChange={e => setEditNewSubgoalInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') addSubgoalInModal();
                  }}
                />
                <button 
                  id="edit-add-subgoal-btn" 
                  className="add-subgoal-btn" 
                  aria-label="Add subgoal"
                  type="button"
                  onClick={addSubgoalInModal}
                >
                  <i className="fas fa-plus"></i>
                </button>
              </div>

              <div className="modal-buttons">
                <button id="save-goal-edit" className="btn-confirm" onClick={handleSaveGoalEdit}>Save</button>
                <button id="cancel-goal-edit" className="btn-cancel" onClick={() => setEditingGoal(null)}>Cancel</button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(confirmDialog)}
        title="Confirm"
        message={confirmDialog?.message}
        confirmLabel="Yes"
        cancelLabel="No"
        onConfirm={confirmDialog?.onConfirm}
        onCancel={() => setConfirmDialog(null)}
        isDanger
      />
    </>
  );
}
