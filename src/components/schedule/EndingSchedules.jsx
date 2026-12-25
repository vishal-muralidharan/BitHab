import { endingSchedules } from '../../utils/schedule';
import { parseLocalDateStr } from '../../utils/date';

const shortDate = (dateStr) => parseLocalDateStr(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

function message({ name, endDate, ongoing }) {
  return ongoing
    ? `${name}: could not add more days. Check your connection.`
    : `${name}: schedule ends on ${shortDate(endDate)}`;
}

/**
 * Says which schedules run out within a week, so that a habit never stops without a word.
 * onOpen gets the activity id and the sub-activity id (or null). With `summary`, several fit on one line.
 */
export default function EndingSchedules({ patterns, activities, today, summary = false, onOpen }) {
  const ending = endingSchedules(patterns, activities, today);
  if (ending.length === 0) return null;

  const lines = summary && ending.length > 1
    ? [{ key: 'all', text: `${ending.length} schedules end within a week`, item: ending[0] }]
    : ending.map(item => ({ key: item.id, text: message(item), item }));

  return (
    <div className="ending-schedules" role="status">
      {lines.map(({ key, text, item }) => (
        <button key={key} type="button" className="ending-schedule" onClick={() => onOpen(item.activityId, item.subActivityId)}>
          <i className="fas fa-hourglass-half" aria-hidden="true"></i>
          <span>{text}</span>
        </button>
      ))}
    </div>
  );
}
