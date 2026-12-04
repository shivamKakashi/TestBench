import { useState } from 'react';
import { RunDetails } from '@/components/run/RunDetails';
import { RunHeadline } from '@/components/run/RunHeadline';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Label, TextArea } from '@/components/ui/Field';
import { Tabs } from '@/components/ui/Tabs';
import { timeOf } from '@/lib/format';
import { KEYS, storage } from '@/lib/storage';
import { Sig } from '@/lib/signature';
import type { Language, Run, Signature } from '@/lib/types';

export type OutputTab = 'results' | 'custom' | 'subs';

interface Props {
  tab: OutputTab;
  onTab: (t: OutputTab) => void;
  runs: Run[];
  shownRun: Run | null;
  onShowRun: (id: string) => void;
  languages: Language[];
  signature: Signature | null;
  canRun: boolean;
  onCustomRun: (input: string) => void;
}

function ResultsTab({ run, languages }: { run: Run | null; languages: Language[] }) {
  if (!run) {
    return (
      <EmptyState>
        <strong>No results yet.</strong><br />
        Click <strong>Run</strong> to test your code on the sample tests, or <strong>Submit</strong> to be graded on all tests.
      </EmptyState>
    );
  }
  const title = run.kind === 'submit' ? 'Submission' : run.custom ? 'Custom input run' : 'Sample test run';
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <strong>{title}</strong>
        <RunHeadline run={run} />
        <span className="text-xs text-slate-500">{languages.find((l) => l.id === run.language)?.label ?? run.language} · {timeOf(run.createdAt)}</span>
      </div>
      <RunDetails run={run} />
    </div>
  );
}

function CustomTab({ signature, canRun, onRun }: { signature: Signature | null; canRun: boolean; onRun: (input: string) => void }) {
  const [input, setInput] = useState(() => storage.get<string>(KEYS.customInput) ?? '');
  const change = (v: string) => { setInput(v); storage.set(KEYS.customInput, v); };
  return (
    <div className="space-y-3">
      <div>
        <Label htmlFor="custom-input">{signature ? 'Custom input (one parameter after another)' : 'Program input (stdin)'}</Label>
        {signature && <pre className="mb-2 text-xs whitespace-pre-wrap text-slate-500">{Sig.describeInputFormat(signature)}</pre>}
        <TextArea id="custom-input" mono rows={5} spellCheck={false} value={input} onChange={(e) => change(e.target.value)} placeholder="Type any input to try your program with…" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => onRun(input)} disabled={!canRun}>▶ Run with this input</Button>
        <span className="text-xs text-slate-500">Output appears under Test results.</span>
      </div>
    </div>
  );
}

function SubmissionsTab({ runs, onShow }: { runs: Run[]; onShow: (id: string) => void }) {
  const subs = runs.filter((r) => r.kind === 'submit').reverse();
  if (!subs.length) return <EmptyState>You have not submitted yet.</EmptyState>;
  return (
    <div className="space-y-2">
      {subs.map((r, i) => (
        <button
          key={r.id} type="button" onClick={() => onShow(r.id)}
          className="flex w-full flex-wrap items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-left text-sm hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
        >
          <strong>#{subs.length - i}</strong>
          <RunHeadline run={r} />
          <span className="text-xs text-slate-500">{timeOf(r.createdAt)}</span>
          {r.summary && <span className="text-xs text-slate-500">samples {r.summary.publicPassed}/{r.summary.publicTotal} · hidden {r.summary.hiddenPassed}/{r.summary.hiddenTotal}</span>}
          <span className="ml-auto text-xs">View ›</span>
        </button>
      ))}
      <p className="text-xs text-slate-500">Your latest submission is your final result.</p>
    </div>
  );
}

export function OutputPanel({ tab, onTab, runs, shownRun, onShowRun, languages, signature, canRun, onCustomRun }: Props) {
  const subCount = runs.filter((r) => r.kind === 'submit').length;
  return (
    <div className="flex h-full min-h-0 flex-col bg-white dark:bg-slate-900">
      <Tabs
        className="shrink-0 px-2"
        value={tab}
        onChange={onTab}
        tabs={[
          { id: 'results', label: 'Test results' },
          { id: 'custom', label: 'Custom input' },
          { id: 'subs', label: 'Submissions', badge: subCount ? <span className="text-slate-400">({subCount})</span> : undefined },
        ]}
      />
      <div className="min-h-0 flex-1 overflow-auto p-3">
        {tab === 'results' && <ResultsTab run={shownRun} languages={languages} />}
        {tab === 'custom' && <CustomTab signature={signature} canRun={canRun} onRun={onCustomRun} />}
        {tab === 'subs' && <SubmissionsTab runs={runs} onShow={(id) => { onShowRun(id); onTab('results'); }} />}
      </div>
    </div>
  );
}
