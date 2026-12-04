import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pill } from '@/components/ui/Pill';
import { StatusDot } from '@/components/ui/StatusDot';
import { downloadWithToken } from '@/lib/api';
import { timeOf } from '@/lib/format';
import type { AdminSession, CandidateSummary, Language } from '@/lib/types';
import { languageLabel, presenceOf } from '../presence';
import { useAction } from '../useAction';

interface Props {
  session: AdminSession;
  candidates: CandidateSummary[];
  languages: Language[];
  token: string;
  now: number;
  onOpen: (id: string) => void;
}

const ratio = (c: CandidateSummary) => c.latestSubmission?.summary?.ratio ?? -1;

/** Scores from each candidate's latest submission. Table on desktop, cards on phones. */
export function ResultsTab({ session, candidates, languages, token, now, onOpen }: Props) {
  const action = useAction();
  const sorted = [...candidates].sort((a, b) => ratio(b) - ratio(a) || a.name.localeCompare(b.name));
  const download = (path: string, name: string) => action(() => downloadWithToken(path, name, token));

  const stale = (c: CandidateSummary) => {
    const l = c.latestSubmission;
    return l && l.testsVersion !== session.testsVersion
      ? <Pill tone="warn" title={`Graded on test version ${l.testsVersion}; tests have since changed to version ${session.testsVersion}`}>v{l.testsVersion}</Pill>
      : null;
  };

  return (
    <Panel
      title="Results"
      actions={<>
        <Button size="sm" onClick={download('/api/admin/results.csv', `results-${session.code}.csv`)}>Download CSV</Button>
        <Button size="sm" onClick={download('/api/admin/export.json', `session-${session.code}.json`)}>Download full JSON</Button>
      </>}
    >
      <p className="mb-3 text-xs text-slate-500">Score = tests passed in the candidate's latest graded submission (its own test snapshot). Click a candidate to see code and every run.</p>
      {!sorted.length ? <EmptyState>No candidates yet.</EmptyState> : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500 uppercase">
                <tr>{['Candidate', 'Status', 'Language', 'Latest submission', 'Samples / Hidden', 'Best', 'Submits / Runs', 'Submitted'].map((h) => <th key={h} className="py-2 pr-3 whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {sorted.map((c) => {
                  const l = c.latestSubmission; const b = c.bestSubmission; const p = presenceOf(c, now);
                  return (
                    <tr key={c.id} onClick={() => onOpen(c.id)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="py-2 pr-3 font-semibold">{c.name}</td>
                      <td className="pr-3 whitespace-nowrap"><span className="inline-flex items-center gap-1.5"><StatusDot state={p.state} />{p.label}</span></td>
                      <td className="pr-3">{languageLabel(languages, c.language)}</td>
                      <td className="pr-3">{l ? <span className="inline-flex items-center gap-1.5"><strong className="font-mono">{l.summary.passed}/{l.summary.total}</strong>{stale(c)}</span> : <span className="text-slate-500">not submitted</span>}</td>
                      <td className="pr-3">{l && `${l.summary.publicPassed}/${l.summary.publicTotal} · ${l.summary.hiddenPassed}/${l.summary.hiddenTotal}`}</td>
                      <td className="pr-3">{b && `${b.summary.passed}/${b.summary.total}`}</td>
                      <td className="pr-3">{c.submitCount} / {c.runCount}</td>
                      <td className="pr-3">{l && timeOf(l.finishedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className="space-y-2 md:hidden">
            {sorted.map((c) => {
              const l = c.latestSubmission; const p = presenceOf(c, now);
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => onOpen(c.id)} className="w-full rounded-lg border border-slate-200 p-3 text-left dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <StatusDot state={p.state} /><strong className="truncate">{c.name}</strong>
                      <span className="ml-auto font-mono text-lg font-bold">{l ? `${l.summary.passed}/${l.summary.total}` : '—'}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-2 text-xs text-slate-500">
                      <span>{languageLabel(languages, c.language)}</span>
                      {l && <span>samples {l.summary.publicPassed}/{l.summary.publicTotal} · hidden {l.summary.hiddenPassed}/{l.summary.hiddenTotal}</span>}
                      <span>{c.submitCount} submits · {c.runCount} runs</span>
                      {stale(c)}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Panel>
  );
}
