import type { Run } from '@/lib/types';
import { runStatusInfo, scoreTone } from '@/lib/verdicts';
import { Pill } from '../ui/Pill';
import { Spinner } from '../ui/Spinner';

/** One pill summing up a run: progress while busy, "3/5 passed" when graded. */
export function RunHeadline({ run }: { run: Pick<Run, 'status' | 'custom' | 'summary' | 'results' | 'total' | 'testIds'> }) {
  const st = runStatusInfo(run.status);
  if (st.busy) {
    const total = run.total ?? run.testIds?.length;
    return (
      <Pill tone="info">
        <Spinner className="size-3" />
        {st.label}
        {run.status === 'running' && ` ${run.results?.length ?? 0}/${total ?? '?'}`}
      </Pill>
    );
  }
  if (run.status === 'done' && run.custom) return <Pill tone="info">Custom run finished</Pill>;
  if (run.status === 'done' && run.summary) {
    const { passed, total } = run.summary;
    return <Pill tone={scoreTone(passed, total)}>{passed}/{total} passed</Pill>;
  }
  return <Pill tone={st.tone}>{st.label}</Pill>;
}
