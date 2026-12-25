import { goalDue } from '../../utils/goals';

const ICONS = { overdue: 'fa-exclamation-circle', soon: 'fa-clock', later: 'fa-calendar' };

/** When a goal is due, in words and with an icon. Nothing without a target date, or once the goal is completed. */
export default function GoalDueLabel({ goal, today }) {
  const due = goalDue(goal, today);
  if (!due) return null;
  return (
    <span className={`goal-due goal-due-${due.state}`}>
      <i className={`fas ${ICONS[due.state]}`} aria-hidden="true"></i>
      {due.text}
    </span>
  );
}
