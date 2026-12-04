import type { TestResult } from '@/lib/types';
import { verdictInfo } from '@/lib/verdicts';
import { Pill } from '../ui/Pill';
import { LabeledBlock } from '../ui/CodeBlock';

const Time = ({ ms }: { ms?: number | null }) => (ms != null ? <span className="text-xs text-slate-500">{ms} ms</span> : null);

/**
 * One test's result. A candidate's hidden tests carry no input: only the verdict is shown.
 * The admin always receives the full input/output, hidden tests included.
 */
export function TestResultItem({ result, defaultOpen }: { result: TestResult; defaultOpen?: boolean }) {
  const v = verdictInfo(result.verdict);
  if (result.input === undefined && result.hidden) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm dark:border-slate-700">
        <Pill tone={v.tone}>{v.label}</Pill>
        <strong>{result.label}</strong>
        <Time ms={result.timeMs} />
        <span className="ml-auto text-xs text-slate-500">input and output hidden</span>
      </div>
    );
  }
  return (
    <details open={defaultOpen} className="rounded-lg border border-slate-200 dark:border-slate-800">
      <summary className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
        <Pill tone={v.tone}>{v.label}</Pill>
        <strong>{result.label}</strong>
        {result.hidden && <Pill tone="warn">hidden</Pill>}
        <Time ms={result.timeMs} />
      </summary>
      <div className="space-y-2 border-t border-slate-200 p-3 dark:border-slate-800">
        {result.message && result.verdict !== 'passed' && <p className="text-xs text-slate-500">{result.message}</p>}
        <div className="grid gap-2 md:grid-cols-3">
          <LabeledBlock label="Input">{result.input}</LabeledBlock>
          {result.expected != null && <LabeledBlock label="Expected output">{result.expected}</LabeledBlock>}
          <LabeledBlock label="Your output">{result.stdout}</LabeledBlock>
        </div>
        {result.stderr && <LabeledBlock label="Errors (stderr)">{result.stderr}</LabeledBlock>}
      </div>
    </details>
  );
}
