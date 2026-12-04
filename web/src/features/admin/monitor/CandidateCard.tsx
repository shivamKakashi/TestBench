import { RunHeadline } from '@/components/run/RunHeadline';
import { Pill } from '@/components/ui/Pill';
import { StatusDot } from '@/components/ui/StatusDot';
import { cn } from '@/lib/cn';
import { ago } from '@/lib/format';
import type { CandidateSummary } from '@/lib/types';
import { presenceOf } from '../presence';

interface Props {
  candidate: CandidateSummary;
  code: string;
  languageLabel: string;
  now: number;
  selected: boolean;
  onSelect: () => void;
}

export function CandidateCard({ candidate: c, code, languageLabel, now, selected, onSelect }: Props) {
  const p = presenceOf(c, now);
  const s = c.latestSubmission;
  const preview = code ? code.split('\n').slice(0, 6).join('\n') : '(no code yet — starter template)';
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex w-full min-w-0 flex-col gap-2 rounded-xl border bg-white p-3 text-left shadow-sm transition hover:border-brand-500 dark:bg-slate-900',
        selected ? 'border-brand-600 ring-2 ring-brand-500/30' : 'border-slate-200 dark:border-slate-800',
      )}
    >
      <div className="flex items-center gap-2">
        <StatusDot state={p.state} title={p.label} />
        <span className="truncate font-semibold">{c.name}</span>
        <span className="ml-auto font-mono text-lg font-bold" title="Latest submission score">{s?.summary ? `${s.summary.passed}/${s.summary.total}` : '—'}</span>
      </div>
      <div className="flex flex-wrap gap-x-1.5 text-xs text-slate-500">
        <span>{p.label}</span>·<span>{languageLabel}</span>·<span>active {ago(c.lastActivity, now)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {c.lastRun ? (
          <>
            <RunHeadline run={{ ...c.lastRun, results: [], total: 0 }} />
            <span className="text-slate-500">{c.lastRun.kind === 'submit' ? 'submit' : c.lastRun.custom ? 'custom run' : 'run'}</span>
          </>
        ) : <Pill>No runs yet</Pill>}
      </div>
      <pre className="h-24 overflow-hidden rounded-md bg-slate-100 p-2 font-mono text-[11px] leading-snug text-slate-600 dark:bg-slate-950 dark:text-slate-400">{preview}</pre>
    </button>
  );
}
