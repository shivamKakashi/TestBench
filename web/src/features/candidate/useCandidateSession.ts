import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { connectSocket, type Socket } from '@/lib/socket';
import { KEYS, storage } from '@/lib/storage';
import { timeOf } from '@/lib/format';
import { clockOffsetOf } from '@/lib/timer';
import { isBusy } from '@/lib/verdicts';
import type { CandidateProblem, CandidateState, Language, Run, Timer } from '@/lib/types';
import { useToast } from '@/components/ui/Toast';
import { clearDrafts, dirtyLanguages, loadDrafts, saveDrafts, type Drafts } from './drafts';

export type CandidatePhase = 'join' | 'connecting' | 'gone';
export interface SaveStatus { text: string; tone?: 'warn' | 'bad' }

/**
 * Everything the candidate page needs: joining, the live socket, code drafts with
 * debounced autosave, runs and submissions. Screens only render what this returns.
 */
export function useCandidateSession(languages: Language[] | null) {
  const toast = useToast();
  const [phase, setPhase] = useState<CandidatePhase>(() => (storage.get<string>(KEYS.candidateToken) ? 'connecting' : 'join'));
  const [goneMessage, setGoneMessage] = useState('');
  const [connectError, setConnectError] = useState<string | null>(null);
  const [view, setView] = useState<CandidateState | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [shownRunId, setShownRunId] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);
  const [save, setSave] = useState<SaveStatus>({ text: '' });
  const [lang, setLang] = useState('python');
  const [code, setCode] = useState('');
  const [clockOffset, setClockOffset] = useState(0);

  // Mutable state used by socket callbacks; React state above is what renders.
  const token = useRef<string | null>(storage.get<string>(KEYS.candidateToken));
  const socket = useRef<Socket | null>(null);
  const drafts = useRef<Drafts>({ language: null, code: {}, dirty: {}, tpl: {} });
  const viewRef = useRef<CandidateState | null>(null);
  const langRef = useRef('python');
  const langs = useRef<Language[]>([]);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const removed = useRef(false);
  const runsRef = useRef<Run[]>([]);
  const replaceRuns = (list: Run[]) => { runsRef.current = list; setRuns(list); };
  langs.current = languages ?? [];

  const persist = () => { if (token.current) saveDrafts(token.current, drafts.current); };
  const baseTemplate = (l: string) => langs.current.find((x) => x.id === l)?.template ?? '';
  const template = (l: string) => viewRef.current?.problem?.templates?.[l] ?? baseTemplate(l);
  const isLive = () => viewRef.current?.timer.status === 'live';

  // ------------------------------------------------------------ saving code
  const push = useCallback((l: string): Promise<boolean> => {
    const s = socket.current;
    if (!s?.connected) { setSave({ text: 'Offline — changes kept on this device', tone: 'warn' }); return Promise.resolve(false); }
    if (!isLive()) return Promise.resolve(false);
    const sent = drafts.current.code[l];
    return new Promise((resolve) => {
      s.timeout(8000).emit('code', { language: l, code: sent }, (err: Error | null, res: { ok: boolean; error?: string; savedAt?: number }) => {
        if (err) { setSave({ text: 'Not saved yet — retrying…', tone: 'warn' }); setTimeout(() => push(l), 2000); return resolve(false); }
        if (!res.ok) { setSave({ text: res.error || 'Not saved', tone: 'bad' }); return resolve(false); }
        if (drafts.current.code[l] === sent) { drafts.current.dirty[l] = false; persist(); }
        setSave({ text: `Saved ${timeOf(res.savedAt)}` });
        resolve(true);
      });
    });
  }, []);

  const flushNow = useCallback(() => {
    if (!pushTimer.current) return Promise.resolve(true);
    clearTimeout(pushTimer.current);
    pushTimer.current = null;
    return push(langRef.current);
  }, [push]);

  /** Push every unsynced language; the current one last so it becomes the server's "current". */
  const flushDirty = useCallback(async () => {
    if (!isLive()) return;
    const order = dirtyLanguages(drafts.current).filter((l) => l !== langRef.current);
    if (drafts.current.dirty[langRef.current]) order.push(langRef.current);
    for (const l of order) await push(l);
  }, [push]);

  // ------------------------------------------------------------ editor content
  /** When the problem's starter code changes, replace drafts the candidate hasn't edited yet. */
  const refreshTemplates = () => {
    const d = drafts.current;
    let changed = false;
    for (const { id: l } of langs.current) {
      const tpl = template(l);
      const current = d.code[l];
      if (current == null || current === tpl) { if (current === tpl) d.tpl[l] = tpl; continue; }
      if (current === d.tpl[l] || current === baseTemplate(l) || current.trim() === '') {
        d.code[l] = tpl; d.tpl[l] = tpl;
        if (l === langRef.current) { d.dirty[l] = true; changed = true; }
      }
    }
    persist();
    return changed;
  };

  /** Show the current language's draft in the editor (the starter code once the problem is revealed). */
  const loadEditor = () => {
    if (!viewRef.current?.problem) return;
    const refreshed = refreshTemplates();
    const d = drafts.current;
    const l = langRef.current;
    if (d.code[l] == null) { d.code[l] = template(l); d.tpl[l] = d.code[l]; persist(); }
    setCode(d.code[l]);
    if (refreshed) flushDirty();
  };

  // ------------------------------------------------------------ server events
  const applyState = (v: CandidateState) => {
    viewRef.current = v;
    setView(v);
    setClockOffset(clockOffsetOf(v.timer));
    const serverRuns = v.runs || [];
    replaceRuns(serverRuns);
    setShownRunId((id) => id ?? serverRuns.at(-1)?.id ?? null);
    const d = drafts.current;
    // Unsynced local edits are newer than the server copy, so they win.
    for (const [l, c] of Object.entries(v.me.code || {})) if (!d.dirty[l]) d.code[l] = c;
    const hadDirty = dirtyLanguages(d).length > 0;
    const next = d.language && d.dirty[d.language] ? d.language : (v.me.language || d.language || 'python');
    d.language = next;
    langRef.current = next;
    setLang(next);
    persist();
    loadEditor();
    if (hadDirty) flushDirty();
  };

  const applySession = (p: { timer: Timer; problem?: CandidateProblem | null }) => {
    const cur = viewRef.current;
    if (!cur) return;
    const next = { ...cur, timer: p.timer, problem: p.problem ?? cur.problem };
    viewRef.current = next;
    setView(next);
    setClockOffset(clockOffsetOf(p.timer));
    loadEditor();
  };

  const upsertRun = (run: Run) => {
    const list = runsRef.current;
    const i = list.findIndex((r) => r.id === run.id);
    if (i >= 0) replaceRuns(list.map((r, j) => (j === i ? run : r)));
    else { replaceRuns([...list, run]); setShownRunId(run.id); }
  };

  const goGone = useCallback((message: string) => {
    removed.current = true;
    socket.current?.disconnect();
    socket.current = null;
    if (token.current) clearDrafts(token.current);
    storage.remove(KEYS.candidateToken);
    token.current = null;
    viewRef.current = null;
    setView(null);
    setGoneMessage(message);
    setPhase('gone');
  }, []);

  const connect = useCallback(() => {
    if (!token.current) return;
    removed.current = false;
    setPhase('connecting');
    setConnectError(null);
    drafts.current = loadDrafts(token.current);
    const s = connectSocket('/candidate', token.current);
    socket.current = s;
    s.on('connect', () => { setConnected(true); setConnectError(null); if (viewRef.current) flushDirty(); });
    s.on('disconnect', () => {
      if (removed.current) return;
      setConnected(false);
      if (viewRef.current) setSave({ text: 'Offline — changes kept on this device', tone: 'warn' });
    });
    s.on('connect_error', (err: Error) => {
      if (err.message === 'unknown_candidate') {
        goGone('This session is no longer available. The admin may have started a new session or removed you. Ask the admin for the current session code.');
      } else {
        setConnected(false);
        setConnectError('Cannot reach the server. Retrying… (check you are on the same Wi-Fi)');
      }
    });
    s.on('state', applyState);
    s.on('session', applySession);
    s.on('run', upsertRun);
    s.on('removed', (p: { message: string }) => goGone(p.message));
  }, [flushDirty, goGone]);

  // Connect once the language list (needed for starter templates) is known.
  useEffect(() => {
    if (!languages || !token.current) return;
    connect();
    return () => { socket.current?.disconnect(); socket.current = null; };
  }, [languages, connect]);

  // ------------------------------------------------------------ actions
  const join = async (sessionCode: string, name: string, rejoinKey?: string) => {
    const res = await api<{ token: string }>('/api/join', { method: 'POST', body: { code: sessionCode, name, rejoinKey: rejoinKey || undefined } });
    token.current = res.token;
    storage.set(KEYS.candidateToken, res.token);
    connect();
  };

  const backToJoin = () => { removed.current = false; setPhase('join'); };

  const editCode = (value: string) => {
    const l = langRef.current;
    if (drafts.current.code[l] === value) return;
    drafts.current.code[l] = value;
    drafts.current.dirty[l] = true;
    persist();
    setCode(value);
    setSave({ text: 'Saving…' });
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => { pushTimer.current = null; push(l); }, 350);
  };

  const changeLanguage = (l: string) => {
    flushNow();
    const d = drafts.current;
    langRef.current = l;
    d.language = l;
    setLang(l);
    if (d.code[l] == null) { d.code[l] = template(l); d.tpl[l] = d.code[l]; d.dirty[l] = true; }
    persist();
    loadEditor();
    push(l);
  };

  const resetCode = () => editCode(template(langRef.current));

  const busyRun = useMemo(() => runs.find(isBusy) ?? null, [runs]);

  const startRun = (kind: 'run' | 'submit', customInput?: string) => {
    const s = socket.current;
    if (!s?.connected) { toast('You are offline. Wait for the connection to return.', 'bad'); return false; }
    if (!isLive() || busyRun) return false;
    if (pushTimer.current) { clearTimeout(pushTimer.current); pushTimer.current = null; }
    const l = langRef.current;
    const payload: Record<string, string> = { language: l, code: drafts.current.code[l] ?? '' };
    if (customInput !== undefined) payload.customInput = customInput;
    s.timeout(10000).emit(kind, payload, (err: Error | null, res: { ok: boolean; error?: string; runId?: string }) => {
      if (err) { toast('The server did not respond. Try again.', 'bad'); return; }
      if (!res.ok) { toast(res.error || 'Could not start the run.', 'bad'); return; }
      setShownRunId(res.runId ?? null);
      drafts.current.dirty[l] = false;
      persist();
      setSave({ text: `Saved ${timeOf(Date.now())}` });
    });
    return true;
  };

  const hasUnsaved = () => dirtyLanguages(drafts.current).length > 0;

  return {
    phase, goneMessage, connectError, view, runs, shownRunId, setShownRunId, connected, save,
    lang, code, clockOffset, busyRun,
    join, backToJoin, editCode, changeLanguage, resetCode, startRun, hasUnsaved,
  };
}

export type CandidateSession = ReturnType<typeof useCandidateSession>;
