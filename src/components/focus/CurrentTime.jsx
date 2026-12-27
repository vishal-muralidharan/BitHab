import { useEffect, useState } from 'react';

/** The time of day above the Deep Focus timer. */
export default function CurrentTime() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const clockTimer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(clockTimer);
  }, []);

  let currentHours = now.getHours();
  const ampm = currentHours >= 12 ? 'PM' : 'AM';
  currentHours = currentHours % 12 || 12;
  const currentHoursStr = String(currentHours).padStart(2, '0');
  const currentMinutesStr = String(now.getMinutes()).padStart(2, '0');

  return (
    <div className="deep-work-current-time">
      <div className="current-time-display">
        <span className="current-hours" id="current-hours">{currentHoursStr}</span>
        <span className="current-separator">:</span>
        <span className="current-minutes" id="current-minutes">{currentMinutesStr}</span>
        <span className="current-ampm" id="current-ampm">{ampm}</span>
      </div>
    </div>
  );
}
