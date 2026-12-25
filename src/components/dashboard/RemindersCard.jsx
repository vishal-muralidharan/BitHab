import { useNavigate } from 'react-router-dom';
import { formatReminderWhen } from '../../utils/date';

export default function RemindersCard({
  reminders: allReminders,
  loading: remindersLoading,
  now,
  isMobileViewport,
  expanded: remindersExpanded,
  onExpandedChange: setRemindersExpanded,
  overflowing,
  listRef: remindersListRef
}) {
  const navigate = useNavigate();
  const reminders = allReminders.filter(r => !r.completed);

  const isReminderExpired = (dateStr, timeStr) => {
    try {
      const reminderDateTime = new Date(`${dateStr}T${timeStr}`);
      return reminderDateTime < new Date();
    } catch {
      return false;
    }
  };

  // Reminders to show
  const sortedReminders = [...reminders].sort((a, b) => {
    const dateTimeA = new Date(`${a.date}T${a.time}`);
    const dateTimeB = new Date(`${b.date}T${b.time}`);
    return dateTimeA - dateTimeB;
  });
  const futureReminders = sortedReminders.filter(r => new Date(`${r.date}T${r.time}`) >= now);
  const pastReminders = sortedReminders.filter(r => new Date(`${r.date}T${r.time}`) < now).reverse();

  let remindersToShow;
  if (remindersExpanded) {
    remindersToShow = sortedReminders;
  } else if (isMobileViewport) {
    remindersToShow = futureReminders.slice(0, 2);
    if (remindersToShow.length < 2 && pastReminders.length > 0) {
      remindersToShow.push(...pastReminders.slice(0, 2 - remindersToShow.length));
    }
  } else {
    remindersToShow = [...futureReminders, ...pastReminders];
  }

  const showRemindersBtn = remindersExpanded || (isMobileViewport ? sortedReminders.length > 2 : overflowing);

  return (
    <section 
      className="reminders-component"
      onClick={(e) => {
        if (e.target.closest('.show-all-btn, .reminder-preview-item, button')) return;
        navigate('/reminders');
      }}
      style={{ cursor: 'pointer' }}
    >
      <div className="section-header">
        <h2><button type="button" className="section-title-link" onClick={(e) => { e.stopPropagation(); navigate('/reminders'); }}>Reminders</button></h2>
        {showRemindersBtn && (
          <button 
            className={`show-all-btn ${remindersExpanded ? 'expanded' : ''}`}
            id="reminders-show-all" 
            title={remindersExpanded ? 'Collapse' : 'Show all'}
            aria-label={remindersExpanded ? 'Collapse' : 'Show all'}
            onClick={(e) => {
              e.stopPropagation();
              setRemindersExpanded(!remindersExpanded);
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M8 10L4 6h8l-4 4z" fill="currentColor"/>
            </svg>
          </button>
        )}
      </div>
      <div ref={remindersListRef} id="reminders-preview" className={`reminders-preview ${remindersExpanded ? 'expanded' : ''}`}>
        {remindersLoading ? (
          <p style={{ padding: '0 1rem', opacity: 0.7 }}>Loading reminders...</p>
        ) : remindersToShow.length === 0 ? (
          <p style={{ padding: '0 1rem', opacity: 0.7 }}>No reminders set.</p>
        ) : (
          remindersToShow.map(reminder => {
            const expired = isReminderExpired(reminder.date, reminder.time);
            return (
              <button
                type="button"
                key={reminder.id}
                className={`reminder-preview-item ${expired ? 'expired' : ''}`}
                onClick={() => navigate('/reminders')}
              >
                <div className="reminder-preview-title">{reminder.text}</div>
                <div className="reminder-preview-time">{formatReminderWhen(reminder.date, reminder.time)}</div>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}
