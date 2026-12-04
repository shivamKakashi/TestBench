import { RunDetails } from '@/components/run/RunDetails';
import { RunHeadline } from '@/components/run/RunHeadline';
import { VerdictChips } from '@/components/run/VerdictChips';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pill } from '@/components/ui/Pill';
import { Spinner } from '@/components/ui/Spinner';
import { timeOf } from '@/lib/format';
import { runKindLabel } from '@/lib/verdicts';
import type { Run } from '@/lib/types';

/** Every run and submission of one candidate, newest first, with full hidden-test detail. */
export function RunHistory({ runs, currentVersion, languageLabel }: { runs: Run[] | undefined; currentVersion: number; languageLabel: (id: string) => string }) {
  if (!runs) return <p className="flex items-center gap-2 p-3 text-sm text-slate-500"><Spinner /> Loading runs…</p>;
  if (!runs.length) return <EmptyState className="m-3">No runs or submissions yet.</EmptyState>;
  return (
    <div className="space-y-2 p-3">
      {[...runs].reverse().map((r) => (
        <details key={r.id} className="rounded-lg border border-slate-200 dark:border-slate-800">
          <summary className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
            <strong>{runKindLabel(r)}</strong>
            <RunHeadline run={r} />
            <span className="text-xs text-slate-500">{languageLabel(r.language)} · {timeOf(r.createdAt)}</span>
            {!r.custom && (r.testsVersion !== currentVersion
              ? <Pill tone="warn" title={`Graded against test version ${r.testsVersion}; current is ${currentVersion}`}>tests v{r.testsVersion}</Pill>
              : <Pill>tests v{r.testsVersion}</Pill>)}
            <VerdictChips results={r.results} />
          </summary>
          <div className="space-y-2 border-t border-slate-200 p-3 dark:border-slate-800">
            <RunDetails run={r} admin />
            <details className="rounded-lg border border-slate-200 dark:border-slate-800">
              <summary className="px-3 py-2 text-sm font-semibold">Code that was run</summary>
              <div className="border-t border-slate-200 p-2 dark:border-slate-800"><CodeBlock className="max-h-96">{r.code}</CodeBlock></div>
            </details>
          </div>
        </details>
      ))}
    </div>
  );
}
