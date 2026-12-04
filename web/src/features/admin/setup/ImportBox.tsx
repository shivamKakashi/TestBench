import { useRef, useState } from 'react';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { TextArea } from '@/components/ui/Field';
import type { ProblemFields, TestCase } from '@/lib/types';
import { parseQuestionJson } from './importQuestion';

/** Paste the question-generator JSON to fill the form. */
export function ImportBox({ onImport }: { onImport: (problem: ProblemFields, tests: TestCase[]) => boolean }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const details = useRef<HTMLDetailsElement>(null);

  const run = () => {
    setError(null);
    let r;
    try { r = parseQuestionJson(text); } catch (ex) { setError((ex as Error).message); return; }
    if (!onImport(r.problem, r.tests)) return;
    setText('');
    if (details.current) details.current.open = false;
  };

  return (
    <Card className="p-4 sm:p-5">
      <details ref={details}>
        <summary>
          <strong>Import problem from JSON</strong>{' '}
          <span className="text-xs text-slate-500">— paste the output of the question-generator prompt</span>
        </summary>
        <div className="mt-3 space-y-3">
          <TextArea
            mono rows={8} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)}
            placeholder='{ "title": "...", "description": "...", "tests": [ { "input": "...", "expected": "...", "hidden": false } ] }'
          />
          {error && <Banner tone="bad" small>{error}</Banner>}
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="primary" onClick={run}>Fill form from JSON</Button>
            <span className="text-xs text-slate-500">This fills the form below and replaces the current tests. Review it, then click <em>Save problem &amp; tests</em>.</span>
          </div>
        </div>
      </details>
    </Card>
  );
}
