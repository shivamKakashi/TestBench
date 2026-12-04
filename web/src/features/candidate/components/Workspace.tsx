import { useEffect, useRef, useState } from 'react';
import { CodeEditor } from '@/components/editor/CodeEditor';
import { Pill } from '@/components/ui/Pill';
import { Tabs } from '@/components/ui/Tabs';
import { useToast } from '@/components/ui/Toast';
import { useBeforeUnload } from '@/hooks/useBeforeUnload';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useNow } from '@/hooks/useNow';
import { cn } from '@/lib/cn';
import { timeLeft } from '@/lib/timer';
import type { Language } from '@/lib/types';
import type { CandidateSession } from '../useCandidateSession';
import { CandidateHeader } from './CandidateHeader';
import { EditorToolbar } from './EditorToolbar';
import { OutputPanel, type OutputTab } from './OutputPanel';
import { ProblemPanel } from './ProblemPanel';

type MobilePane = 'problem' | 'code';

/**
 * The live assessment. Desktop (lg+): problem on the left, editor and output on the right.
 * Phones and tablets: one pane at a time, switched with the tabs under the header.
 */
export function Workspace({ session, languages }: { session: CandidateSession; languages: Language[] }) {
  const { view, runs, shownRunId, busyRun, lang, code, clockOffset } = session;
  const toast = useToast();
  const now = useNow(500, clockOffset);
  const [pane, setPane] = useState<MobilePane>('code');
  const [tab, setTab] = useState<OutputTab>('results');
  const warned = useRef<Record<number, boolean>>({});

  const timer = view!.timer;
  const problem = view!.problem;
  const live = timer.status === 'live';
  const locked = timer.status === 'ended';
  const canRun = live && !busyRun;
  const left = timeLeft(timer, now);

  useDocumentTitle(problem ? `${problem.title} — Coding Assessment` : 'Coding Assessment');
  useBeforeUnload(live && session.hasUnsaved());

  // Warn at 5 minutes and 1 minute left.
  useEffect(() => {
    if (left == null) return;
    for (const mins of [5, 1]) {
      if (left <= mins * 60000 && left > mins * 60000 - 3000 && !warned.current[mins]) {
        warned.current[mins] = true;
        toast(`${mins} minute${mins > 1 ? 's' : ''} left — make sure you submit!`, 'bad');
      }
    }
  }, [left, toast]);

  const showResults = () => { setTab('results'); setPane('code'); };
  const run = () => { if (session.startRun('run')) showResults(); };
  const runCustom = (input: string) => { if (session.startRun('run', input)) showResults(); };
  const submit = () => {
    if (!canRun) return;
    const label = languages.find((l) => l.id === lang)?.label;
    if (!confirm(`Submit your ${label} solution for grading?\n\nIt will be run on the sample tests and ${problem?.hiddenCount ?? 0} hidden test(s). You may submit again later — your latest submission counts.`)) return;
    if (session.startRun('submit')) showResults();
  };
  const reset = () => {
    if (confirm('Replace your code for this language with the starter template? This cannot be undone.')) session.resetCode();
  };

  const shownRun = runs.find((r) => r.id === shownRunId) ?? null;

  return (
    <div className="flex h-dvh flex-col">
      <CandidateHeader view={view!} now={now} connected={session.connected} save={session.save} />
      <Tabs
        className="shrink-0 bg-white lg:hidden dark:bg-slate-900"
        stretch
        value={pane}
        onChange={setPane}
        tabs={[{ id: 'problem', label: 'Problem' }, { id: 'code', label: 'Code & output' }]}
      />
      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            'min-h-0 w-full overflow-y-auto border-slate-200 p-4 sm:p-6 lg:block lg:w-[42%] lg:max-w-2xl lg:border-r xl:w-[38%] dark:border-slate-800',
            pane === 'problem' ? 'block' : 'hidden',
          )}
        >
          {problem && <ProblemPanel problem={problem} timer={timer} runs={runs} />}
        </aside>
        <section className={cn('min-h-0 min-w-0 flex-1 flex-col lg:flex', pane === 'code' ? 'flex' : 'hidden')}>
          <EditorToolbar
            languages={languages} lang={lang} onLanguage={session.changeLanguage} onReset={reset}
            onRun={run} onSubmit={submit} locked={locked} canRun={canRun} running={!!busyRun}
          />
          <div className="relative min-h-[40%] flex-1 overflow-hidden bg-white dark:bg-[#282c34]">
            {locked && (
              <div className="pointer-events-none absolute top-2 right-3 z-10"><Pill tone="bad">🔒 Read-only — session ended</Pill></div>
            )}
            <CodeEditor
              className="h-full" value={code} language={lang} onChange={session.editCode}
              readOnly={locked} onRun={run} onSubmit={submit}
            />
          </div>
          <div className="flex h-[42%] min-h-48 flex-col border-t border-slate-200 dark:border-slate-800">
            <OutputPanel
              tab={tab} onTab={setTab} runs={runs} shownRun={shownRun} onShowRun={session.setShownRunId}
              languages={languages} signature={problem?.signature ?? null} canRun={canRun} onCustomRun={runCustom}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
