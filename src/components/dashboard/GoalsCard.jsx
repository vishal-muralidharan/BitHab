import { useNavigate } from 'react-router-dom';
import GoalDueLabel from '../common/GoalDueLabel';
import { useToday } from '../../hooks/useToday';
import { sortByTargetDate } from '../../utils/goals';

export default function GoalsCard({
  goals,
  loading: goalsLoading,
  isMobileViewport,
  expanded: goalsExpanded,
  onExpandedChange: setGoalsExpanded,
  overflowing,
  listRef: goalListRef,
  onToggle
}) {
  const navigate = useNavigate();
  const today = useToday();

  // Goals to show
  const activeGoals = sortByTargetDate(goals.filter(g => !g.completed));
  const completedGoals = goals.filter(g => g.completed);
  const goalsToShow = goalsExpanded
    ? [...activeGoals, ...completedGoals]
    : (isMobileViewport ? activeGoals.slice(0, 4) : activeGoals);

  const showGoalsBtn = goalsExpanded || completedGoals.length > 0 || (isMobileViewport ? activeGoals.length > 4 : overflowing);

  return (
    <section 
      className="goals-component"
      onClick={(e) => {
        if (e.target.closest('.show-all-btn, .goal-item, button')) return;
        navigate('/goals');
      }}
      style={{ cursor: 'pointer' }}
    >
      <div className="section-header">
        <h2><button type="button" className="section-title-link" onClick={(e) => { e.stopPropagation(); navigate('/goals'); }}>Goals</button></h2>
        {showGoalsBtn && (
          <button 
            className={`show-all-btn ${goalsExpanded ? 'expanded' : ''}`}
            id="goals-show-all" 
            title={goalsExpanded ? 'Collapse' : 'Show all'}
            aria-label={goalsExpanded ? 'Collapse' : 'Show all'}
            onClick={(e) => {
              e.stopPropagation();
              setGoalsExpanded(!goalsExpanded);
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M8 10L4 6h8l-4 4z" fill="currentColor"/>
            </svg>
          </button>
        )}
      </div>
      <ul ref={goalListRef} id="goal-list" className={`goal-list ${goalsExpanded ? 'expanded' : ''}`}>
        {goalsLoading ? (
          <p style={{ padding: '0 1rem', opacity: 0.7 }}>Loading goals...</p>
        ) : activeGoals.length === 0 && completedGoals.length === 0 ? (
          <p style={{ padding: '0 1rem', opacity: 0.7 }}>Add a goal to get started.</p>
        ) : activeGoals.length === 0 && !goalsExpanded ? (
          <p style={{ padding: '0 1rem', opacity: 0.7 }}>All goals completed! 🎉</p>
        ) : (
          goalsToShow.map(goal => (
            <li 
              key={goal.id} 
              className={`goal-item ${goal.completed ? 'completed' : 'pending'}`}
              data-id={goal.id}
            >
              <button
                type="button"
                className="goal-item-toggle"
                aria-pressed={Boolean(goal.completed)}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggle(goal.id);
                }}
                title={goal.completed ? "Click to mark as pending" : "Click to mark as completed"}
              >
                <span style={{ textDecoration: goal.completed ? 'line-through' : 'none' }}>
                  {goal.name || goal.title}
                </span>
                <GoalDueLabel goal={goal} today={today} />
              </button>
            </li>
          ))
        )}
      </ul>
    </section>
  );
}
