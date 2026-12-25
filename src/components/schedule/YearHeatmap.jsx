import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, parseLocalDateStr } from '../../utils/date';
import { yearWeeks } from '../../utils/streaks';

const STATES = {
  done: { label: 'Done', mark: '' },
  missed: { label: 'Missed', mark: '×' },
  skipped: { label: 'Skipped', mark: '–' },
  planned: { label: 'Scheduled', mark: '○' },
  none: { label: 'Nothing logged', mark: '' }
};
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ARROWS = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };

const longDate = (day) => parseLocalDateStr(day).toLocaleDateString('en-US', {
  weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'
});

/** The past year of one habit, a column for each week. The mark and the text say the state, so colour is never needed. */
export default function YearHeatmap({ name, stateOf, today }) {
  const weeks = useMemo(() => yearWeeks(today), [today]);
  const scrollRef = useRef(null);
  const [selected, setSelected] = useState(today);
  const describe = (day) => `${longDate(day)}: ${STATES[stateOf(day)].label}`;
  const firstDay = weeks[0][0];

  // The latest weeks are at the right end
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
  }, [weeks]);

  const handleKeyDown = (event) => {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    const next = addDays(selected, step);
    if (next < firstDay || next > today) return;
    setSelected(next);
    scrollRef.current.querySelector(`[data-day="${next}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };

  const months = weeks.map((week, i) => {
    const month = week[0].slice(0, 7);
    // The first column is often the end of a month, and its name would run into the next one
    return i > 0 && month !== weeks[i - 1][0].slice(0, 7)
      ? parseLocalDateStr(week[0]).toLocaleDateString('en-US', { month: 'short' })
      : '';
  });

  return (
    <div className="year-heatmap">
      <p className="heatmap-readout" role="status">{describe(selected)}</p>
      <div
        ref={scrollRef}
        className="heatmap-scroll"
        tabIndex={0}
        role="group"
        aria-label={`Past year of ${name}. Use the arrow keys to read each day.`}
        onKeyDown={handleKeyDown}
      >
        <table>
          <caption className="visually-hidden">Past year of {name}, one column for each week</caption>
          <thead>
            <tr aria-hidden="true">
              <td></td>
              {months.map((month, i) => <td key={weeks[i][0]} className="heatmap-month"><span>{month}</span></td>)}
            </tr>
          </thead>
          <tbody>
            {WEEKDAYS.map((weekday, row) => (
              <tr key={weekday}>
                <th scope="row"><abbr title={weekday}>{weekday.slice(0, 3)}</abbr></th>
                {weeks.map(week => {
                  const day = week[row];
                  if (!day) return <td key={week[0]}></td>;
                  const state = stateOf(day);
                  return (
                    <td key={week[0]}>
                      <div
                        className={`heatmap-day ${state} ${day === selected ? 'selected' : ''}`}
                        data-day={day}
                        title={describe(day)}
                        onClick={() => setSelected(day)}
                      >
                        <span aria-hidden="true">{STATES[state].mark}</span>
                        <span className="visually-hidden">{describe(day)}</span>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="heatmap-legend" aria-label="What the marks mean">
        {Object.entries(STATES).map(([state, { label, mark }]) => (
          <li key={state}><span className={`heatmap-day ${state}`} aria-hidden="true">{mark}</span>{label}</li>
        ))}
      </ul>
    </div>
  );
}
