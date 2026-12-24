import { useState } from 'react';
import Modal from '../common/Modal';

/**
 * Dialog to jump to a month and filter the calendar by one activity. Mounted only while it is open,
 * so its draft starts from what the calendar shows.
 */
export default function YearMonthPicker({ initialDate, initialActivityId, activities, onApply, onClose }) {
  const [pickerYear, setPickerYear] = useState(() => initialDate.getFullYear());
  const [pickerMonth, setPickerMonth] = useState(() => initialDate.getMonth());
  const [pickerActivityId, setPickerActivityId] = useState(initialActivityId || '');
  // Read once: the year list runs from five years back to two ahead, stretched to the year the calendar shows
  const [years] = useState(() => {
    const currentYear = new Date().getFullYear();
    const shownYear = initialDate.getFullYear();
    const first = Math.min(currentYear - 5, shownYear);
    const last = Math.max(currentYear + 2, shownYear);
    return Array.from({ length: last - first + 1 }, (_, i) => first + i);
  });

  const handleApplyYearMonth = () => {
    const newDate = new Date(parseInt(pickerYear, 10), parseInt(pickerMonth, 10), 1);
    onApply(newDate, pickerActivityId || null);
  };

  return (
    <Modal title="Select Year, Month, and Activity" onClose={onClose}>
      <div id="year-month-picker-modal" className="custom-modal-body">
        <div className="year-month-picker">
          <div className="year-picker-section">
            <label htmlFor="year-select">Year:</label>
            <select 
              id="year-select" 
              className="picker-select"
              value={pickerYear}
              onChange={(e) => setPickerYear(Number(e.target.value))}
            >
              {years.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div className="month-picker-section">
            <label htmlFor="month-select">Month:</label>
            <select 
              id="month-select" 
              className="picker-select"
              value={pickerMonth}
              onChange={(e) => setPickerMonth(Number(e.target.value))}
            >
              {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((name, idx) => (
                <option key={name} value={idx}>{name}</option>
              ))}
            </select>
          </div>
          <div className="activity-picker-section">
            <label htmlFor="activity-select">Activity:</label>
            <select 
              id="activity-select" 
              className="picker-select"
              value={pickerActivityId}
              onChange={(e) => setPickerActivityId(e.target.value)}
            >
              <option value="">All Activities</option>
              {activities.map(act => (
                <option key={act.id} value={act.id}>{act.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="modal-actions">
          <button 
            id="apply-year-month" 
            className="btn-confirm header-btn year-month-apply"
            onClick={handleApplyYearMonth}
          >
            Apply
          </button>
          <button 
            id="cancel-year-month" 
            className="btn-cancel header-btn year-month-cancel"
            onClick={() => onClose()}
          >
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  );
}
