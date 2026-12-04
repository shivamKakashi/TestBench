import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { ServerInfo } from '@/lib/types';

/** Loads /api/info, retrying every 3 s while the server is unreachable. */
export function useServerInfo() {
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const data = await api<ServerInfo>('/api/info');
        if (!cancelled) { setInfo(data); setError(null); }
      } catch (ex) {
        if (cancelled) return;
        setError((ex as Error).message);
        timer = setTimeout(load, 3000);
      }
    };
    load();
    return () => { cancelled = true; clearTimeout(timer); };
  }, []);
  return { info, setInfo, error };
}
