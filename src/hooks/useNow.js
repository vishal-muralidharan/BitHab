import { useState, useEffect } from 'react';

// The current time as state, refreshed every `intervalMs`, so a page that stays open follows the clock.
// Reading new Date() in the render body is impure, so pages read the time from here instead.
export function useNow(intervalMs = 60000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
