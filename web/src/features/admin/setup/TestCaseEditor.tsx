import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Checkbox, Label, TextArea } from '@/components/ui/Field';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pill } from '@/components/ui/Pill';
import { cn } from '@/lib/cn';
import { Sig } from '@/lib/signature';
import type { Signature } from '@/lib/types';
import type { DraftTest, ProblemFormApi } from './useProblemForm';

/** Function mode: how the test reads as a call, or what is wrong with it. */
function TestPreview({ test, sig }: { test: DraftTest; sig: Signature }) {
  try {
    const args = Sig.formatArgs(sig, test.input).replace(/\n/g, ', ');
    const ret = Sig.formatReturn(sig, test.expected);
    return <div className="mt-2 font-mono text-xs break-all text-emerald-700 dark:text-emerald-400">✓ {sig.functionName}({args}) → {ret}</div>;
  } catch (ex) {
    return <div className="mt-2 text-xs text-rose-600 dark:text-rose-400">⚠ {(ex as Error).message}</div>;
  }
}

function TestRow({ test, index, form, fnMode, sig }: { test: DraftTest; index: number; form: ProblemFormApi; fnMode: boolean; sig: Signature | null }) {
  const id = `t${test.key}`;
  return (
    <div className={cn('rounded-lg border border-l-4 p-3 dark:border-slate-800', test.hidden ? 'border-l-amber-400' : 'border-l-emerald-500')}>
      <div className="flex flex-wrap items-center gap-2">
        <strong className="text-sm">Test {index + 1}</strong>
        <Pill tone={test.hidden ? 'warn' : 'ok'}>{test.hidden ? 'hidden' : 'public'}</Pill>
        <span className="flex-1" />
        <Checkbox type="checkbox" label="Hidden" checked={test.hidden} onChange={(e) => form.updateTest(test.key, { hidden: e.target.checked })} />
        <Button size="sm" variant="ghost" onClick={() => form.moveTestUp(test.key)} disabled={index === 0} title="Move up" aria-label="Move up">↑</Button>
        <Button size="sm" variant="danger-outline" onClick={() => form.removeTest(test.key)}>Remove</Button>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${id}-in`}>{fnMode ? 'Input (parameters, one after another)' : 'Input (stdin)'}</Label>
          <TextArea id={`${id}-in`} mono rows={3} spellCheck={false} value={test.input} onChange={(e) => form.updateTest(test.key, { input: e.target.value })} />
        </div>
        <div>
          <Label htmlFor={`${id}-out`}>{fnMode ? 'Expected return value' : 'Expected output'}</Label>
          <TextArea id={`${id}-out`} mono rows={3} spellCheck={false} value={test.expected} onChange={(e) => form.updateTest(test.key, { expected: e.target.value })} />
        </div>
      </div>
      {sig && <TestPreview test={test} sig={sig} />}
    </div>
  );
}

export function TestCaseEditor({ form }: { form: ProblemFormApi }) {
  const fnMode = form.mode === 'function';
  const hasPublic = form.tests.some((t) => !t.hidden);
  return (
    <div className="space-y-3">
      {form.tests.length > 0 && !hasPublic && <Banner tone="warn" small>No public samples: candidates' <em>Run</em> will only compile their code.</Banner>}
      {form.tests.length
        ? form.tests.map((t, i) => <TestRow key={t.key} test={t} index={i} form={form} fnMode={fnMode} sig={form.sigCheck.sig} />)
        : <EmptyState>No test cases yet. Add at least one before starting.</EmptyState>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => form.addTest(false)}>+ Public sample</Button>
        <Button size="sm" onClick={() => form.addTest(true)}>+ Hidden test</Button>
      </div>
    </div>
  );
}
