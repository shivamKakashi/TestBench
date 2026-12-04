import type { Run, RunStatus, Verdict } from './types';

export type Tone = 'ok' | 'bad' | 'warn' | 'info' | 'neutral';

const VERDICTS: Record<Verdict, { label: string; short: string; tone: Tone }> = {
  passed: { label: 'Passed', short: '✓', tone: 'ok' },
  finished: { label: 'Finished', short: '✓', tone: 'info' },
  wrong_answer: { label: 'Wrong answer', short: 'WA', tone: 'bad' },
  time_limit: { label: 'Time limit exceeded', short: 'TLE', tone: 'warn' },
  memory_limit: { label: 'Memory limit exceeded', short: 'MLE', tone: 'warn' },
  runtime_error: { label: 'Runtime error', short: 'RE', tone: 'bad' },
  output_limit: { label: 'Output limit exceeded', short: 'OLE', tone: 'warn' },
  system_error: { label: 'System error', short: 'SE', tone: 'bad' },
};

export const verdictInfo = (v: string | undefined) =>
  VERDICTS[v as Verdict] ?? { label: v || 'Pending', short: '…', tone: 'neutral' as Tone };

const RUN_STATUS: Record<RunStatus, { label: string; tone: Tone; busy?: boolean }> = {
  queued: { label: 'Queued', tone: 'info', busy: true },
  compiling: { label: 'Compiling', tone: 'info', busy: true },
  running: { label: 'Running tests', tone: 'info', busy: true },
  done: { label: 'Finished', tone: 'ok' },
  compile_error: { label: 'Compilation error', tone: 'bad' },
  system_error: { label: 'Could not run', tone: 'bad' },
};

export const runStatusInfo = (s: string) => RUN_STATUS[s as RunStatus] ?? { label: s, tone: 'neutral' as Tone };
export const isBusy = (run: Pick<Run, 'status'>) => !!runStatusInfo(run.status).busy;

export function runKindLabel(run: Pick<Run, 'kind' | 'custom'>): string {
  return run.kind === 'submit' ? 'Submission' : run.custom ? 'Custom run' : 'Run';
}

/** Pass ratio as a tone: all passed = ok, none = bad, some = warn. */
export function scoreTone(passed: number, total: number): Tone {
  if (total === 0) return 'neutral';
  return passed === total ? 'ok' : passed === 0 ? 'bad' : 'warn';
}
