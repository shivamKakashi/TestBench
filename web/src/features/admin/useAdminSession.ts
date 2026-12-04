import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { connectSocket, emitAck, type Socket } from '@/lib/socket';
import { KEYS, storage } from '@/lib/storage';
import { clockOffsetOf } from '@/lib/timer';
import type {
  AdminFull, AdminSession, CandidateCode, CandidateSummary, LanAddress, Language, QueueInfo, Run, SandboxStatus, ServerInfo,
} from '@/lib/types';
import { useToast } from '@/components/ui/Toast';

export type AdminPhase = 'login' | 'connecting' | 'ready';

/**
 * The admin's live connection: login/logout, the full session snapshot and every
 * incremental update from the server. There is deliberately no way to write candidate code.
 */
export function useAdminSession(info: ServerInfo | null) {
  const toast = useToast();
  const [token, setToken] = useState<string | null>(() => storage.get<string>(KEYS.adminToken));
  const [connected, setConnected] = useState(true);
  const [session, setSession] = useState<AdminSession | null>(null);
  const [candidates, setCandidates] = useState<Record<string, CandidateSummary>>({});
  const [order, setOrder] = useState<string[]>([]);
  const [codes, setCodes] = useState<Record<string, CandidateCode>>({});
  const [runsByCand, setRunsByCand] = useState<Record<string, Run[]>>({});
  const [sandbox, setSandbox] = useState<SandboxStatus | null>(null);
  const [lan, setLan] = useState<LanAddress[]>([]);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [queue, setQueue] = useState<QueueInfo | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  /** Increments on every full snapshot (connect, new session) so dependents can reload. */
  const [fullVersion, setFullVersion] = useState(0);
  const socket = useRef<Socket | null>(null);

  const signIn = (t: string) => { storage.set(KEYS.adminToken, t); setToken(t); };
  const signOut = useCallback(() => {
    storage.remove(KEYS.adminToken);
    socket.current?.disconnect();
    socket.current = null;
    setSession(null);
    setToken(null);
  }, []);

  useEffect(() => {
    if (!token || !info) return;
    const s = connectSocket('/admin', token);
    socket.current = s;
    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    s.on('connect_error', (err: Error) => {
      if (err.message === 'unauthorized') { toast('Please log in again.'); signOut(); } else setConnected(false);
    });
    s.on('full', (d: AdminFull) => {
      setSession(d.session);
      setCandidates(Object.fromEntries(d.candidates.map((c) => [c.id, c])));
      setOrder(d.candidates.map((c) => c.id));
      setCodes(d.codes);
      setSandbox(d.sandbox);
      setLan(d.lan);
      setLanguages(d.languages);
      setClockOffset(d.session ? clockOffsetOf(d.session.timer) : 0);
      setRunsByCand({});
      setFullVersion((v) => v + 1);
    });
    s.on('session', (sess: AdminSession) => { setSession(sess); setClockOffset(clockOffsetOf(sess.timer)); });
    s.on('candidate', (c: CandidateSummary) => {
      setCandidates((m) => ({ ...m, [c.id]: c }));
      setOrder((o) => (o.includes(c.id) ? o : [...o, c.id]));
    });
    s.on('candidate:removed', ({ candidateId }: { candidateId: string }) => {
      const drop = <T,>(m: Record<string, T>) => { const { [candidateId]: _gone, ...rest } = m; return rest; };
      setCandidates(drop);
      setCodes(drop);
      setRunsByCand(drop);
      setOrder((o) => o.filter((id) => id !== candidateId));
    });
    s.on('code', (c: CandidateCode) => setCodes((m) => ({ ...m, [c.candidateId]: c })));
    s.on('run', (run: Run) => setRunsByCand((m) => {
      const list = run.candidateId ? m[run.candidateId] : undefined;
      if (!list || !run.candidateId) return m; // only kept for candidates whose runs were loaded
      const i = list.findIndex((r) => r.id === run.id);
      return { ...m, [run.candidateId]: i >= 0 ? list.map((r, j) => (j === i ? run : r)) : [...list, run] };
    }));
    s.on('sandbox', setSandbox);
    s.on('queue', setQueue);
    return () => { s.disconnect(); if (socket.current === s) socket.current = null; };
  }, [token, info, toast, signOut]);

  const emit = useCallback(<T = Record<string, unknown>,>(event: string, payload?: unknown, timeoutMs?: number) =>
    emitAck<T>(socket.current, event, payload, timeoutMs), []);

  const loadRuns = useCallback(async (candidateId: string) => {
    const r = await emit<{ runs: Run[] }>('candidate:runs', { candidateId });
    setRunsByCand((m) => ({ ...m, [candidateId]: r.runs }));
  }, [emit]);

  const logout = async () => {
    try { await api('/api/admin/logout', { method: 'POST', token }); } catch { /* ignore */ }
    signOut();
  };

  const phase: AdminPhase = !token ? 'login' : session ? 'ready' : 'connecting';
  const candidateList = order.map((id) => candidates[id]).filter(Boolean);

  return {
    phase, token, connected, session, candidates, candidateList, codes, runsByCand, sandbox, setSandbox,
    lan, languages, queue, clockOffset, fullVersion,
    signIn, logout, emit, loadRuns,
  };
}

export type AdminSessionApi = ReturnType<typeof useAdminSession>;
