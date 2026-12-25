import { REPEATS } from '../../utils/reminders';

export default function RepeatField({ id, value, onChange }) {
  return (
    <div className="repeat-section">
      <label htmlFor={id}>Repeat:</label>
      <select id={id} className="datetime-input" value={value} onChange={e => onChange(e.target.value)}>
        <option value="">Never</option>
        {Object.entries(REPEATS).map(([type, { label }]) => <option key={type} value={type}>{label}</option>)}
      </select>
    </div>
  );
}
