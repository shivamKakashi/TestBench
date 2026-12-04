import type { Run } from '@/lib/types';
import { isBusy } from '@/lib/verdicts';
import { plural } from '@/lib/format';
import { Banner } from '../ui/Banner';
import { LabeledBlock } from '../ui/CodeBlock';
import { Pill } from '../ui/Pill';
import { Spinner } from '../ui/Spinner';
import { TestResultItem } from './TestResultItem';

/** Everything about one run: system/compile errors, the grade, then each test. */
export function RunDetails({ run, admin = false }: { run: Run; admin?: boolean }) {
  const sm = run.summary;
  if (run.compile && !run.compile.ok) {
    return (
      <div className="space-y-2">
        <Banner tone="bad"><strong>Compilation failed.</strong> Fix the errors below and run again.</Banner>
        <LabeledBlock label="Compiler output">{run.compile.output}</LabeledBlock>
      </div>
    );
  }
  const remaining = (run.total ?? run.testIds?.length ?? 0) - run.results.length;
  return (
    <div className="space-y-2">
      {run.status === 'system_error' && <Banner tone="bad"><strong>Could not run this code.</strong> {run.error || 'Unknown error.'}</Banner>}
      {run.compile?.ok && run.compile.output?.trim() && (
        <details className="rounded-lg border border-slate-200 dark:border-slate-800">
          <summary className="px-3 py-2"><Pill tone="warn">Compiler warnings</Pill></summary>
          <div className="border-t border-slate-200 p-3 dark:border-slate-800"><LabeledBlock label="Compiler output">{run.compile.output}</LabeledBlock></div>
        </details>
      )}
      {run.status === 'done' && !run.custom && sm && (
        sm.total === 0
          ? <Banner tone="info">There are no test cases to run yet. Your code compiled successfully.</Banner>
          : run.kind === 'submit' && (
            <Banner tone={sm.passed === sm.total ? 'ok' : 'warn'}>
              <strong>Submission graded: {sm.passed}/{sm.total} tests passed.</strong>{' '}
              Samples {sm.publicPassed}/{sm.publicTotal} · Hidden {sm.hiddenPassed}/{sm.hiddenTotal}
            </Banner>
          )
      )}
      {run.results.map((r, i) => (
        <TestResultItem key={i} result={r} defaultOpen={(r.verdict !== 'passed' && !admin) || !!run.custom} />
      ))}
      {isBusy(run) && remaining > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-500 dark:border-slate-700">
          <Spinner /> {plural(remaining, 'test')} remaining…
        </div>
      )}
    </div>
  );
}
