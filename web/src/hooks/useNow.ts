import { useEffect, useState } from 'react';

/** Current time, refreshed every `intervalMs`. `offset` corrects for the server clock. */
export function useNow(intervalMs = 500, offset = 0): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now + offset;
}
