import { useEffect, useRef } from 'react';
import { CodeEditor } from '@/components/editor/CodeEditor';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Pill } from '@/components/ui/Pill';
import { StatusDot } from '@/components/ui/StatusDot';
import { ago } from '@/lib/format';
import type { CandidateCode, CandidateSummary, Run } from '@/lib/types';
import { presenceOf } from '../presence';
import { RunHistory } from './RunHistory';

interface Props {
  candidate: CandidateSummary;
  code: CandidateCode | undefined;
  runs: Run[] | undefined;
  now: number;
  testsVersion: number;
  languageLabel: (id: string) => string;
  onClose: () => void;
  onRemove: () => void;
}

/** Live, read-only view of one candidate's code next to their run history. */
export function CandidateDetail({ candidate: c, code, runs, now, testsVersion, languageLabel, onClose, onRemove }: Props) {
  const p = presenceOf(c, now);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [c.id]);
  const language = code?.language ?? c.language;
  return (
    <div ref={ref} className="mt-4 grid scroll-mt-20 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card className="flex min-h-0 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
          <StatusDot state={p.state} />
          <strong className="truncate">{c.name}</strong>
          <Pill>{languageLabel(language)}</Pill>
          <Pill tone="info" title="The admin can never edit a candidate's code">🔒 Read-only</Pill>
          <span className="ml-auto text-xs text-slate-500">{p.label} · code updated {code?.codeUpdatedAt ? ago(code.codeUpdatedAt, now) : 'never'}</span>
          <Button size="sm" variant="ghost" onClick={onClose} aria-label="Close">✕</Button>
        </div>
        <div className="h-[55dvh] min-h-72 xl:h-[640px]">
          <CodeEditor className="h-full" value={code?.code ?? ''} language={language} readOnly minimal />
        </div>
      </Card>
      <Card className="flex min-h-0 flex-col overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
          <strong>Runs &amp; submissions</strong>
          <Button size="sm" variant="danger-outline" className="ml-auto" onClick={onRemove}>Remove candidate</Button>
        </div>
        <div className="max-h-[70dvh] overflow-auto xl:max-h-[640px]">
          <RunHistory runs={runs} currentVersion={testsVersion} languageLabel={languageLabel} />
        </div>
      </Card>
    </div>
  );
}
