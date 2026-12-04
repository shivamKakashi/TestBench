import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sig } from '@/lib/signature';
import type { AdminSession, LibraryQuestion, LibrarySummary, Param, ParamType, ProblemFields, Signature, TestCase } from '@/lib/types';

export type AnswerMode = 'stdin' | 'function';
export const TEXT_FIELDS = ['title', 'description', 'inputFormat', 'outputFormat', 'constraints', 'examples'] as const;
type TextField = (typeof TEXT_FIELDS)[number];
export interface FormFields extends Record<TextField, string> { timeLimitMs: string; memoryLimitMb: string }
export interface DraftTest extends TestCase { key: number }
export interface SigDraft { functionName: string; returnType: ParamType; params: Param[] }

type Emit = <T = Record<string, unknown>>(event: string, payload?: unknown) => Promise<T>;

let nextKey = 1;
const withKeys = (tests: TestCase[]): DraftTest[] => tests.map((t) => ({ input: t.input, expected: t.expected, hidden: !!t.hidden, id: t.id, key: nextKey++ }));
const blankSig = (): SigDraft => ({ functionName: 'solve', returnType: 'int', params: [{ name: 'nums', type: 'int[]' }] });
const toFields = (p: Partial<ProblemFields>): FormFields => ({
  title: p.title ?? '', description: p.description ?? '', inputFormat: p.inputFormat ?? '', outputFormat: p.outputFormat ?? '',
  constraints: p.constraints ?? '', examples: p.examples ?? '',
  timeLimitMs: String(p.timeLimitMs ?? ''), memoryLimitMb: String(p.memoryLimitMb ?? ''),
});

/**
 * Draft of the problem & tests being edited, separate from what the session uses until
 * saved. Saving also stores the question in the library (as a new entry unless one was loaded).
 */
export function useProblemForm(session: AdminSession | null, emit: Emit, fullVersion: number) {
  const [fields, setFields] = useState<FormFields>(() => toFields({}));
  const [mode, setModeState] = useState<AnswerMode>('stdin');
  const [sig, setSig] = useState<SigDraft>(blankSig);
  const [tests, setTests] = useState<DraftTest[]>([]);
  const [dirty, setDirtyState] = useState(false);
  const [libraryId, setLibraryId] = useState<string | null>(null);
  const [library, setLibrary] = useState<LibrarySummary[]>([]);
  const dirtyRef = useRef(false);
  const sessionId = useRef<string | null>(null);

  const setDirty = (d: boolean) => { dirtyRef.current = d; setDirtyState(d); };

  const fill = useCallback((problem: Partial<ProblemFields>, list: TestCase[]) => {
    setFields(toFields(problem));
    setModeState(problem.signature ? 'function' : 'stdin');
    setSig(problem.signature ? structuredClone(problem.signature) : blankSig());
    setTests(withKeys(list));
  }, []);

  const fillFromSession = useCallback((s: AdminSession) => {
    setLibraryId(s.problem.libraryId ?? null);
    fill(s.problem, s.tests);
    setDirty(false);
  }, [fill]);

  // Follow the session while there are no unsaved edits; a new session always resets the form.
  useEffect(() => {
    if (!session) return;
    if (session.id !== sessionId.current) { sessionId.current = session.id; dirtyRef.current = false; }
    if (!dirtyRef.current) fillFromSession(session);
  }, [session, fillFromSession]);

  const loadLibrary = useCallback(async () => {
    try { setLibrary((await emit<{ questions: LibrarySummary[] }>('library:list')).questions); } catch { /* offline: keep the old list */ }
  }, [emit]);
  useEffect(() => { if (fullVersion) loadLibrary(); }, [fullVersion, loadLibrary]);

  /** The signature as typed, validated, or the reason it is invalid. */
  const sigCheck = useMemo((): { sig: Signature | null; error: string | null } => {
    if (mode !== 'function') return { sig: null, error: null };
    try { return { sig: Sig.normalizeSignature(sig), error: null }; } catch (ex) { return { sig: null, error: (ex as Error).message }; }
  }, [mode, sig]);

  // ---- editing
  const edit = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setDirty(true); };
  const setField = (k: keyof FormFields, v: string) => { setFields((f) => ({ ...f, [k]: v })); setDirty(true); };
  const setMode = edit(setModeState);
  const updateSig = (patch: Partial<SigDraft>) => { setSig((s) => ({ ...s, ...patch })); setDirty(true); };
  const updateParam = (i: number, patch: Partial<Param>) => updateSig({ params: sig.params.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const removeParam = (i: number) => updateSig({ params: sig.params.filter((_, j) => j !== i) });
  const addParam = () => {
    const used = new Set(sig.params.map((p) => p.name));
    let n = 1;
    while (used.has(`arg${n}`)) n++;
    updateSig({ params: [...sig.params, { name: `arg${n}`, type: 'int' }] });
  };

  const addTest = (hidden: boolean) => { setTests((t) => [...t, { input: '', expected: '', hidden, key: nextKey++ }]); setDirty(true); };
  const updateTest = (key: number, patch: Partial<TestCase>) => { setTests((t) => t.map((x) => (x.key === key ? { ...x, ...patch } : x))); setDirty(true); };
  const removeTest = (key: number) => { setTests((t) => t.filter((x) => x.key !== key)); setDirty(true); };
  const moveTestUp = (key: number) => {
    setTests((t) => {
      const i = t.findIndex((x) => x.key === key);
      if (i <= 0) return t;
      const next = [...t];
      [next[i - 1], next[i]] = [next[i], next[i - 1]];
      return next;
    });
    setDirty(true);
  };

  // ---- save / revert
  const save = async () => {
    if (mode === 'function' && sigCheck.error) throw new Error(`Function: ${sigCheck.error}`);
    const problem: ProblemFields = {
      ...fields,
      timeLimitMs: Number(fields.timeLimitMs) || 2000,
      memoryLimitMb: Number(fields.memoryLimitMb) || 256,
      signature: sigCheck.sig,
    };
    const r = await emit<{ libraryId?: string; changed?: boolean; version?: number }>('problem:save', {
      problem, tests: tests.map(({ input, expected, hidden, id }) => ({ input, expected, hidden, id })), libraryId,
    });
    setDirty(false);
    if (r.libraryId) setLibraryId(r.libraryId);
    loadLibrary();
    return r;
  };
  const revert = () => { if (session) fillFromSession(session); };

  // ---- library
  const loadQuestion = async (id: string) => {
    const { question } = await emit<{ question: LibraryQuestion }>('library:get', { id });
    setLibraryId(question.id);
    fill(question.problem, question.tests);
    setDirty(true);
    return question;
  };
  const deleteQuestion = async (id: string) => {
    await emit('library:delete', { id });
    if (libraryId === id) setLibraryId(null);
    await loadLibrary();
  };
  const newBlank = () => {
    setLibraryId(null);
    fill({ title: '', timeLimitMs: 2000, memoryLimitMb: 256, signature: null }, []);
    setDirty(true);
  };
  /** An imported question is saved as a NEW library entry; earlier ones are kept. */
  const applyImport = (problem: ProblemFields, list: TestCase[]) => {
    setLibraryId(null);
    fill(problem, list);
    setDirty(true);
  };

  return {
    fields, mode, sig, sigCheck, tests, dirty, libraryId, library,
    setField, setMode, updateSig, updateParam, removeParam, addParam,
    addTest, updateTest, removeTest, moveTestUp,
    save, revert, loadQuestion, deleteQuestion, newBlank, applyImport,
  };
}

export type ProblemFormApi = ReturnType<typeof useProblemForm>;
