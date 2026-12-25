import { useState } from 'react';
import { useReminders } from '../context/ReminderContext';
import { useFeatureFlags } from '../context/FeatureFlagContext';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { useOpenedItem } from '../hooks/useOpenedItem';
import { formatLocalDateStr, formatReminderWhen, nextTimeToday } from '../utils/date';
import { userMessageFor } from '../utils/docSize';
import { logError } from '../utils/reportError';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import AlertSettings from '../components/schedule/AlertSettings';
import RepeatField from '../components/schedule/RepeatField';
import { canExport, reminderToCalendar } from '../utils/calendarFile';
import { downloadFile } from '../utils/download';
import { nextReminderDate, REPEATS } from '../utils/reminders';

export default function Reminders() {
  const { isEnabled } = useFeatureFlags();
  const {
    status, reminders, loading, addReminder, editReminder, deleteReminder, completeReminder, reopenReminder
  } = useReminders();
  const { run, error: actionError, clearError } = useAsyncAction();
  // From a search result
  useOpenedItem(status === 'ready');

  // Add Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [text, setText] = useState('');
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return formatLocalDateStr(d);
  });
  const [time, setTime] = useState('09:00');
  const [quickDay, setQuickDay] = useState(1);
  const [repeat, setRepeat] = useState('');
  const [validationError, setValidationError] = useState(null);

  // Edit Modal State
  const [editingReminder, setEditingReminder] = useState(null);
  const [editText, setEditText] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editQuickDay, setEditQuickDay] = useState(null);
  const [editRepeat, setEditRepeat] = useState('');
  const [editValidationError, setEditValidationError] = useState(null);

  // Confirmation Modal State
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [doneMessage, setDoneMessage] = useState('');

  const isReminderActive = (dateStr, timeStr) => {
    try {
      const reminderDateTime = new Date(`${dateStr}T${timeStr}`);
      return reminderDateTime > new Date();
    } catch {
      return true;
    }
  };

  const openAddModal = () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setDate(formatLocalDateStr(tomorrow));
    setTime('09:00');
    setQuickDay(1);
    setRepeat('');
    setText('');
    setValidationError(null);
    setShowAddModal(true);
  };

  const handleQuickDate = (days, isEdit = false) => {
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + days);

    const timeValue = days === 0 ? nextTimeToday() : '09:00';
    const dateValue = formatLocalDateStr(targetDate);

    if (isEdit) {
      setEditDate(dateValue);
      setEditTime(timeValue);
      setEditQuickDay(days);
      setEditValidationError(null);
    } else {
      setDate(dateValue);
      setTime(timeValue);
      setQuickDay(days);
      setValidationError(null);
    }
  };

  const handleAddSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!text.trim()) {
      setValidationError('Please enter reminder text');
      return;
    }
    if (!date || !time) {
      setValidationError('Please select both date and time');
      return;
    }

    const reminderDateTime = new Date(`${date}T${time}`);
    const now = new Date();
    if (isNaN(reminderDateTime.getTime()) || reminderDateTime <= now) {
      setValidationError('Please select a future date and time');
      return;
    }

    try {
      await addReminder(text.trim(), date, time, repeat);
      setShowAddModal(false);
      setText('');
      setValidationError(null);
    } catch (error) {
      logError("Failed to add reminder:", error);
      setValidationError(userMessageFor(error, 'Failed to save reminder. Please try again.'));
    }
  };

  const openEditModal = (reminder) => {
    setEditingReminder(reminder);
    setEditText(reminder.text);
    setEditDate(reminder.date);
    setEditTime(reminder.time || '09:00');
    setEditQuickDay(null);
    setEditRepeat(reminder.repeat?.type || '');
    setEditValidationError(null);
  };

  const handleSaveEdit = async () => {
    if (!editingReminder) return;
    if (!editText.trim()) {
      setEditValidationError('Please enter reminder text');
      return;
    }
    if (!editDate || !editTime) {
      setEditValidationError('Please select both date and time');
      return;
    }

    // A future time is only required when the date or time changed, so the text of an expired reminder can still be edited
    const dateTimeChanged = editDate !== editingReminder.date || editTime !== (editingReminder.time || '09:00');
    if (dateTimeChanged) {
      const reminderDateTime = new Date(`${editDate}T${editTime}`);
      const now = new Date();
      if (isNaN(reminderDateTime.getTime()) || reminderDateTime <= now) {
        setEditValidationError('Please select a future date and time');
        return;
      }
    }

    try {
      await editReminder(editingReminder.id, editText.trim(), editDate, editTime, editRepeat);
      setEditingReminder(null);
      setEditValidationError(null);
    } catch (error) {
      logError("Failed to edit reminder:", error);
      setEditValidationError(userMessageFor(error, 'Failed to save changes. Please try again.'));
    }
  };

  const handleComplete = async (reminder) => {
    const next = reminder.repeat && formatReminderWhen(nextReminderDate(reminder), reminder.time);
    setDoneMessage('');
    const saved = await run(() => completeReminder(reminder), 'Could not update the reminder. Please try again.');
    if (saved) setDoneMessage(next ? `"${reminder.text}" is done. Next: ${next}` : `"${reminder.text}" is done.`);
  };

  const handleExport = async (reminder) => {
    setDoneMessage('');
    const saved = await run(
      async () => downloadFile(`bithab-reminder-${reminder.date}.ics`, reminderToCalendar(reminder), 'text/calendar;charset=utf-8'),
      'Could not make the calendar file. Please try again.'
    );
    if (saved) setDoneMessage(`Calendar file for "${reminder.text}" downloaded. Open it to add the reminder. Later changes in BitHab do not reach your calendar.`);
  };

  const handleReopen = (reminder) => {
    setDoneMessage('');
    return run(() => reopenReminder(reminder.id), 'Could not update the reminder. Please try again.');
  };

  const requestDelete = (reminder) => {
    setConfirmDialog({
      message: 'Are you sure you want to delete this reminder?',
      onConfirm: async () => {
        await run(() => deleteReminder(reminder.id), 'Could not delete reminder. Please try again.');
        setConfirmDialog(null);
      }
    });
  };

  // Sort reminders by date and time
  const sortedReminders = [...reminders].sort((a, b) => {
    const dateTimeA = new Date(`${a.date}T${a.time}`);
    const dateTimeB = new Date(`${b.date}T${b.time}`);
    return dateTimeA - dateTimeB;
  });
  const openReminders = sortedReminders.filter(r => !r.completed);
  const doneReminders = sortedReminders.filter(r => r.completed).reverse();

  const renderReminder = (reminder) => {
    const { id, text: name, date: day, time: at, completed, repeat: repeats } = reminder;
    return (
      <li key={id} className={`reminder-item ${completed ? 'done' : !isReminderActive(day, at) ? 'expired' : ''}`} data-id={id}>
        <button
          type="button"
          className="reminder-check"
          aria-label={completed ? `Mark not done: ${name}` : `Mark done: ${name}`}
          onClick={() => (completed ? handleReopen(reminder) : handleComplete(reminder))}
        >
          <i className={completed ? 'fas fa-check-circle' : 'far fa-circle'} aria-hidden="true"></i>
        </button>
        <div className="reminder-content">
          <span className="reminder-text">{name}</span>
          <span className="reminder-datetime">
            {formatReminderWhen(day, at)}{repeats && ` · ${REPEATS[repeats.type].label}`}
          </span>
        </div>
        <div className="reminder-actions">
          {isEnabled('calendarExport') && canExport(reminder) && (
            <button className="edit-btn" aria-label="Add to calendar" title="Add to calendar" onClick={() => handleExport(reminder)}>
              <i className="fas fa-calendar-plus" aria-hidden="true"></i>
            </button>
          )}
          <button className="edit-btn" aria-label="Edit reminder" onClick={() => openEditModal(reminder)}>
            <i className="fas fa-pen" aria-hidden="true"></i>
          </button>
          <button className="delete-btn" aria-label="Delete reminder" onClick={() => requestDelete(reminder)}>
            <i className="fas fa-trash" aria-hidden="true"></i>
          </button>
        </div>
      </li>
    );
  };

  return (
    <>
      <div className="management-column">
        <div className="page-header">
          <h1>Reminders</h1>
          <p className="page-subtitle">Set reminders for future events</p>
        </div>

        {isEnabled('reminderAlerts') && <AlertSettings />}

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

        <div className="add-item-form reminder-form">
          <button 
            type="button" 
            id="add-reminder-btn" 
            className="add-reminder-main-btn"
            onClick={openAddModal}
          >
            <i className="fas fa-plus icon-prefix" aria-hidden="true" style={{ marginRight: '0.5rem' }}></i>
            <span>Add New Reminder</span>
          </button>
        </div>

        <p className="reminder-done-message" role="status">{doneMessage}</p>

        <ul id="reminder-list" className="reminder-list">
          {loading ? (
            <li style={{ padding: '1rem', textAlign: 'center', opacity: 0.7 }}>Loading reminders...</li>
          ) : sortedReminders.length === 0 ? (
            <p style={{ padding: '0 1rem', opacity: 0.7 }}>No reminders set. Add one to get started.</p>
          ) : openReminders.length === 0 ? (
            <p style={{ padding: '0 1rem', opacity: 0.7 }}>No open reminders.</p>
          ) : (
            openReminders.map(renderReminder)
          )}
        </ul>

        {doneReminders.length > 0 && (
          <section className="done-reminders" aria-labelledby="done-title">
            <h2 id="done-title">Done ({doneReminders.length})</h2>
            <ul className="reminder-list">{doneReminders.map(renderReminder)}</ul>
          </section>
        )}
      </div>

      {/* DateTime Picker Modal (Add Reminder) */}
      {showAddModal && (
        <Modal title="Add New Reminder" onClose={() => setShowAddModal(false)}>
          <div className="custom-modal-body datetime-picker-content" style={{ minWidth: 0, maxWidth: 'none' }}>
            {validationError && (
              <div className="form-error">
                <i className="fas fa-exclamation-circle"></i>
                {validationError}
              </div>
            )}
            <div className="reminder-form-section">
              <label htmlFor="modal-reminder-text" className="visually-hidden">Reminder details</label>
              <input 
                type="text" 
                id="modal-reminder-text" 
                className="modal-input" 
                placeholder="What would you like to be reminded about?"
                value={text}
                onChange={e => {
                  setText(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') handleAddSubmit();
                }}
                autoFocus
              />
            </div>
            <div className="datetime-picker">
              <div className="date-section">
                <label htmlFor="picker-date">Date:</label>
                <input 
                  type="date" 
                  id="picker-date" 
                  className="datetime-input"
                  value={date}
                  onChange={e => {
                    setDate(e.target.value);
                    setQuickDay(null);
                    if (validationError) setValidationError(null);
                  }}
                />
              </div>
              <div className="time-section">
                <label htmlFor="picker-time">Time:</label>
                <input 
                  type="time" 
                  id="picker-time" 
                  className="datetime-input"
                  value={time}
                  onChange={e => {
                    setTime(e.target.value);
                    setQuickDay(null);
                    if (validationError) setValidationError(null);
                  }}
                />
              </div>
              <RepeatField id="picker-repeat" value={repeat} onChange={setRepeat} />
              <div className="quick-date-buttons">
                <button 
                  type="button" 
                  className={`quick-btn ${quickDay === 0 ? 'selected' : ''}`}
                  onClick={() => handleQuickDate(0, false)}
                >
                  Today
                </button>
                <button 
                  type="button" 
                  className={`quick-btn ${quickDay === 1 ? 'selected' : ''}`}
                  onClick={() => handleQuickDate(1, false)}
                >
                  Tomorrow
                </button>
                <button 
                  type="button" 
                  className={`quick-btn ${quickDay === 7 ? 'selected' : ''}`}
                  onClick={() => handleQuickDate(7, false)}
                >
                  Next Week
                </button>
              </div>
            </div>
            <div className="modal-buttons">
              <button 
                id="confirm-datetime" 
                className="btn-confirm" 
                onClick={handleAddSubmit}
              >
                Add Reminder
              </button>
              <button 
                id="cancel-datetime" 
                className="btn-cancel" 
                onClick={() => setShowAddModal(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Edit Reminder Modal */}
      {editingReminder && (
        <Modal title="Edit Reminder" onClose={() => setEditingReminder(null)}>
          <div className="custom-modal-body datetime-picker-content" style={{ minWidth: 0, maxWidth: 'none' }}>
            {editValidationError && (
              <div className="form-error">
                <i className="fas fa-exclamation-circle"></i>
                {editValidationError}
              </div>
            )}
            <div className="reminder-form-section">
              <label htmlFor="edit-reminder-name" className="visually-hidden">Reminder details</label>
              <input 
                type="text" 
                id="edit-reminder-name" 
                className="modal-input" 
                placeholder="What would you like to be reminded about?"
                value={editText}
                onChange={e => {
                  setEditText(e.target.value);
                  if (editValidationError) setEditValidationError(null);
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') handleSaveEdit();
                }}
                autoFocus
              />
            </div>
            <div className="datetime-picker">
              <div className="date-section">
                <label htmlFor="edit-picker-date">Date:</label>
                <input 
                  type="date" 
                  id="edit-picker-date" 
                  className="datetime-input"
                  value={editDate}
                  onChange={e => {
                    setEditDate(e.target.value);
                    setEditQuickDay(null);
                    if (editValidationError) setEditValidationError(null);
                  }}
                />
              </div>
              <div className="time-section">
                <label htmlFor="edit-picker-time">Time:</label>
                <input 
                  type="time" 
                  id="edit-picker-time" 
                  className="datetime-input"
                  value={editTime}
                  onChange={e => {
                    setEditTime(e.target.value);
                    setEditQuickDay(null);
                    if (editValidationError) setEditValidationError(null);
                  }}
                />
              </div>
              <RepeatField id="edit-picker-repeat" value={editRepeat} onChange={setEditRepeat} />
              <div className="quick-date-buttons">
                <button 
                  type="button" 
                  className={`quick-btn ${editQuickDay === 0 ? 'selected' : ''}`}
                  onClick={() => handleQuickDate(0, true)}
                >
                  Today
                </button>
                <button 
                  type="button" 
                  className={`quick-btn ${editQuickDay === 1 ? 'selected' : ''}`}
                  onClick={() => handleQuickDate(1, true)}
                >
                  Tomorrow
                </button>
                <button 
                  type="button" 
                  className={`quick-btn ${editQuickDay === 7 ? 'selected' : ''}`}
                  onClick={() => handleQuickDate(7, true)}
                >
                  Next Week
                </button>
              </div>
            </div>
            <div className="modal-buttons">
              <button 
                id="save-reminder-edit" 
                className="btn-confirm" 
                onClick={handleSaveEdit}
              >
                Save Changes
              </button>
              <button 
                id="cancel-reminder-edit" 
                className="btn-cancel" 
                onClick={() => setEditingReminder(null)}
              >
                Cancel
              </button>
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
