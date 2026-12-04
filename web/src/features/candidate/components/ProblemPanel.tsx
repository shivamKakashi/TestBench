import type { ReactNode } from 'react';
import { Banner } from '@/components/ui/Banner';
import { Card } from '@/components/ui/Card';
import { LabeledBlock } from '@/components/ui/CodeBlock';
import { Pill } from '@/components/ui/Pill';
import { Sig } from '@/lib/signature';
import { plural } from '@/lib/format';
import type { CandidateProblem, Run, Sample, Signature, Timer } from '@/lib/types';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">{title}</h3>
      {children}
    </section>
  );
}
const Prose = ({ text }: { text: string }) => <div className="text-sm leading-relaxed whitespace-pre-wrap">{text}</div>;

function SampleCard({ sample, index, sig }: { sample: Sample; index: number; sig: Signature | null }) {
  let asArgs: { args: string; ret: string } | null = null;
  if (sig) {
    try { asArgs = { args: Sig.formatArgs(sig, sample.input), ret: Sig.formatReturn(sig, sample.expected) }; } catch { asArgs = null; }
  }
  return (
    <Card className="mt-2 p-3">
      <strong className="text-sm">Sample {index + 1}</strong>
      {asArgs ? (
        <>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <LabeledBlock label="Arguments">{asArgs.args}</LabeledBlock>
            <LabeledBlock label="Returns">{asArgs.ret}</LabeledBlock>
          </div>
          <details className="mt-2 text-xs text-slate-500">
            <summary>Raw input / output (format for custom input)</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <LabeledBlock label="Input">{sample.input}</LabeledBlock>
              <LabeledBlock label="Output">{sample.expected}</LabeledBlock>
            </div>
          </details>
        </>
      ) : (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <LabeledBlock label="Input">{sample.input}</LabeledBlock>
          <LabeledBlock label="Expected output">{sample.expected}</LabeledBlock>
        </div>
      )}
    </Card>
  );
}

function StatusBanner({ timer, runs }: { timer: Timer; runs: Run[] }) {
  if (timer.status === 'ended') {
    const last = runs.filter((r) => r.kind === 'submit' && r.status === 'done' && r.summary).at(-1);
    return (
      <Banner tone="bad" className="mb-4">
        <strong>{timer.endReason === 'timer' ? "Time's up — the session has ended." : 'The admin has ended the session.'}</strong>{' '}
        Editing, running and submitting are disabled.{' '}
        {last?.summary ? <>Your final submission scored <strong>{last.summary.passed}/{last.summary.total}</strong>.</> : 'You did not submit a solution.'}
      </Banner>
    );
  }
  if (!timer.endsAt) return null;
  return (
    <Banner tone="info" small className="mb-4">
      ⏱ <strong>This assessment is timed.</strong> When the timer reaches 00:00 the session ends automatically: editing, running and submitting stop,
      and your <strong>latest submission</strong> is your final result. Submit before time runs out.
    </Banner>
  );
}

export function ProblemPanel({ problem, timer, runs }: { problem: CandidateProblem; timer: Timer; runs: Run[] }) {
  const sig = problem.signature;
  return (
    <article>
      <StatusBanner timer={timer} runs={runs} />
      <h1 className="text-xl font-semibold sm:text-2xl">{problem.title}</h1>
      <div className="mt-2 flex flex-wrap gap-2">
        <Pill>⏱ {problem.timeLimitMs} ms per test</Pill>
        <Pill>💾 {problem.memoryLimitMb} MB</Pill>
        {sig && <Pill tone="info">Function</Pill>}
      </div>
      {sig && (
        <Section title="Function to complete">
          <pre className="overflow-x-auto rounded-md bg-slate-100 p-2 font-mono text-sm whitespace-pre-wrap dark:bg-slate-950">{Sig.signatureText(sig)}</pre>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Write only this function. Its arguments are given to you and the value you <strong>return</strong> is checked, so you don't read input or
            print the answer yourself. Anything you print goes to the stderr panel, which is useful for debugging.
          </p>
        </Section>
      )}
      <Section title="Description"><Prose text={problem.description || '—'} /></Section>
      {problem.inputFormat && <Section title="Input"><Prose text={problem.inputFormat} /></Section>}
      {problem.outputFormat && <Section title="Output"><Prose text={problem.outputFormat} /></Section>}
      {problem.constraints && <Section title="Constraints"><Prose text={problem.constraints} /></Section>}
      {problem.examples && <Section title="Examples"><Prose text={problem.examples} /></Section>}
      <Section title="Sample tests">
        {problem.samples.length
          ? problem.samples.map((s, i) => <SampleCard key={i} sample={s} index={i} sig={sig} />)
          : <p className="text-sm text-slate-500">No sample tests have been published.</p>}
      </Section>
      {problem.hiddenCount > 0 && (
        <p className="mt-4 text-xs text-slate-500">
          When you submit, your code is also graded on {plural(problem.hiddenCount, 'hidden test')}. You will see whether each passed, but not its input or output.
        </p>
      )}
    </article>
  );
}
