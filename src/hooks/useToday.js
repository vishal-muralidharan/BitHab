import { useEffect, useState } from 'react';
import { formatLocalDateStr } from '../utils/date';

/** The local day as YYYY-MM-DD. It redraws only when the day changes, not every minute like useNow. */
export function useToday() {
  const [today, setToday] = useState(() => formatLocalDateStr());
  useEffect(() => {
    const id = setInterval(() => setToday(formatLocalDateStr()), 60000);
    return () => clearInterval(id);
  }, []);
  return today;
}
