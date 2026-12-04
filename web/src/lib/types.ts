/** Shapes of the data the server sends. Kept in one place so every screen agrees on them. */
import type { Signature } from '@shared/signature.mjs';

export type { Signature, ParamType, Param } from '@shared/signature.mjs';

export interface Language { id: string; label: string; mode: string; template: string }

export interface LanAddress { iface: string; address: string; url: string; virtual: boolean; public?: boolean }

export interface ServerInfo {
  hasPin: boolean;
  isLocal: boolean;
  hosting?: 'lan' | 'codespaces' | 'public';
  port: number;
  lan: LanAddress[];
  languages: Language[];
}

export type SessionStatus = 'lobby' | 'live' | 'ended';

export interface Timer {
  status: SessionStatus;
  durationMin: number | null;
  startedAt: number | null;
  endsAt: number | null;
  endedAt: number | null;
  endReason: 'timer' | 'admin' | null;
  serverNow: number;
}

export interface ProblemFields {
  title: string;
  description: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  examples: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  signature: Signature | null;
}

export interface Sample { input: string; expected: string }

/** The problem as a candidate sees it (no hidden tests). */
export interface CandidateProblem extends ProblemFields {
  samples: Sample[];
  hiddenCount: number;
  templates: Record<string, string> | null;
}

export interface TestCase { id?: string; input: string; expected: string; hidden: boolean }

export type Verdict =
  | 'passed' | 'finished' | 'wrong_answer' | 'time_limit' | 'memory_limit'
  | 'runtime_error' | 'output_limit' | 'system_error';

export type RunStatus = 'queued' | 'compiling' | 'running' | 'done' | 'compile_error' | 'system_error';

export interface TestResult {
  label: string;
  verdict: Verdict;
  hidden?: boolean;
  timeMs?: number | null;
  message?: string;
  /** Missing for hidden tests in a candidate's view. */
  input?: string;
  expected?: string | null;
  stdout?: string;
  stderr?: string;
}

export interface RunSummary {
  passed: number; total: number; ratio: number;
  publicPassed: number; publicTotal: number;
  hiddenPassed: number; hiddenTotal: number;
}

export interface Run {
  id: string;
  candidateId?: string;
  kind: 'run' | 'submit';
  custom?: boolean;
  status: RunStatus;
  language: string;
  createdAt: number;
  finishedAt?: number | null;
  results: TestResult[];
  total?: number;
  testIds?: string[];
  summary?: RunSummary | null;
  compile?: { ok: boolean; output: string } | null;
  error?: string | null;
  testsVersion?: number;
  code?: string;
}

// ---- candidate
export interface CandidateMe {
  name: string;
  rejoinKey: string;
  language: string | null;
  code: Record<string, string>;
}

export interface CandidateState {
  me: CandidateMe;
  timer: Timer;
  problem: CandidateProblem | null;
  runs: Run[];
}

// ---- admin
export interface AdminSession {
  id: string;
  code: string;
  codeFormatted: string;
  maxCandidates: number;
  timer: Timer;
  problem: ProblemFields & { libraryId?: string | null };
  tests: TestCase[];
  testsVersion: number;
}

export interface SubmissionRef {
  summary: RunSummary;
  testsVersion: number;
  finishedAt: number;
}

export interface CandidateSummary {
  id: string;
  name: string;
  connected: boolean;
  lastActivity: number;
  language: string;
  lastRun: Pick<Run, 'status' | 'kind' | 'custom' | 'summary'> | null;
  latestSubmission: SubmissionRef | null;
  bestSubmission: SubmissionRef | null;
  submitCount: number;
  runCount: number;
}

export interface CandidateCode { candidateId: string; language: string; code: string; codeUpdatedAt: number | null }

export interface SandboxStatus {
  ready: boolean;
  message: string;
  detail?: string;
  cli: string;
  image: string;
  checkedAt: number;
}

export interface QueueInfo { active: number; waiting: number; max: number }

export interface AdminFull {
  session: AdminSession;
  candidates: CandidateSummary[];
  codes: Record<string, CandidateCode>;
  sandbox: SandboxStatus | null;
  lan: LanAddress[];
  languages: Language[];
}

export interface LibrarySummary {
  id: string;
  title: string;
  mode: 'function' | 'stdin';
  publicTests: number;
  hiddenTests: number;
  updatedAt: number;
}

export interface LibraryQuestion { id: string; problem: ProblemFields; tests: TestCase[] }

export interface SelfTestResult { label: string; ok: boolean; totalMs: number; detail?: string }
