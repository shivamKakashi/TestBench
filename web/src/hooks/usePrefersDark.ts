import { useEffect, useState } from 'react';

const query = () => window.matchMedia?.('(prefers-color-scheme: dark)');

/** Follows the operating system's light/dark setting live. */
export function usePrefersDark(): boolean {
  const [dark, setDark] = useState(() => !!query()?.matches);
  useEffect(() => {
    const mq = query();
    if (!mq) return;
    const onChange = () => setDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return dark;
}
