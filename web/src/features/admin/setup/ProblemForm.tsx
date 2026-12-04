import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { Field, Input, Label, TextArea } from '@/components/ui/Field';
import { Pill } from '@/components/ui/Pill';
import { cn } from '@/lib/cn';
import type { Language } from '@/lib/types';
import { SignatureEditor } from './SignatureEditor';
import { TestCaseEditor } from './TestCaseEditor';
import type { AnswerMode, FormFields, ProblemFormApi } from './useProblemForm';

const TEXT_AREAS: Array<{ key: keyof FormFields; label: string; rows: number; hint?: string; mono?: boolean }> = [
  { key: 'inputFormat', label: 'Input format', rows: 3 },
  { key: 'outputFormat', label: 'Output format', rows: 3 },
  { key: 'constraints', label: 'Constraints', rows: 3 },
  { key: 'examples', label: 'Examples / explanation', rows: 5, mono: true, hint: '(free text; public sample tests are also shown automatically)' },
];

function ModeOption({ value, current, onChange, label }: { value: AnswerMode; current: AnswerMode; onChange: (m: AnswerMode) => void; label: string }) {
  return (
    <label className={cn('flex flex-1 cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm', current === value ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10' : 'border-slate-200 dark:border-slate-700')}>
      <input type="radio" name="f-mode" className="mt-0.5 accent-brand-600" checked={current === value} onChange={() => onChange(value)} />
      {label}
    </label>
  );
}

interface Props {
  form: ProblemFormApi;
  languages: Language[];
  testsVersion: number;
  onSave: () => Promise<void>;
}

export function ProblemForm({ form, languages, testsVersion, onSave }: Props) {
  const [saving, setSaving] = useState(false);
  const { fields } = form;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try { await onSave(); } finally { setSaving(false); }
  };
  const revert = () => { if (!form.dirty || confirm('Discard unsaved changes?')) form.revert(); };

  return (
    <form onSubmit={submit} autoComplete="off">
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Problem">
          <Field label="Title" htmlFor="f-title">
            <Input id="f-title" maxLength={200} required value={fields.title} onChange={(e) => form.setField('title', e.target.value)} />
          </Field>
          <Field label="Description" htmlFor="f-description">
            <TextArea id="f-description" rows={7} value={fields.description} onChange={(e) => form.setField('description', e.target.value)} />
          </Field>
          <div className="mb-3">
            <Label>How candidates answer</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <ModeOption value="stdin" current={form.mode} onChange={form.setMode} label="Full program (reads stdin, prints stdout)" />
              <ModeOption value="function" current={form.mode} onChange={form.setMode} label="Function (HackerRank style)" />
            </div>
          </div>
          {form.mode === 'function' && <SignatureEditor form={form} languages={languages} />}
          {TEXT_AREAS.map((f) => (
            <Field key={f.key} label={f.label} hint={f.hint} htmlFor={`f-${f.key}`}>
              <TextArea id={`f-${f.key}`} rows={f.rows} mono={f.mono} value={fields[f.key]} onChange={(e) => form.setField(f.key, e.target.value)} />
            </Field>
          ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Time limit per test (ms)" htmlFor="f-time" className="mb-0">
              <Input id="f-time" type="number" min={100} max={20000} step={100} value={fields.timeLimitMs} onChange={(e) => form.setField('timeLimitMs', e.target.value)} />
            </Field>
            <Field label="Memory limit (MB)" htmlFor="f-mem" className="mb-0">
              <Input id="f-mem" type="number" min={32} max={2048} step={32} value={fields.memoryLimitMb} onChange={(e) => form.setField('memoryLimitMb', e.target.value)} />
            </Field>
          </div>
          <p className="mt-2 text-xs text-slate-500">Defaults: 2000 ms and 256 MB. Limits are wall-clock time per test and memory per program; Java and Node.js receive extra headroom for their runtime.</p>
        </Panel>
        <Panel title="Test cases" badge={<Pill>version {testsVersion}</Pill>}>
          <p className="mb-3 text-xs text-slate-500">
            <Pill tone="ok">public</Pill> samples are visible to candidates and used by <em>Run</em>.{' '}
            <Pill tone="warn">hidden</Pill> tests are only used when grading a <em>Submit</em>; candidates see pass/fail only.
            Output is compared after trimming trailing spaces and trailing blank lines.
          </p>
          <TestCaseEditor form={form} />
        </Panel>
      </div>
      <div className="sticky bottom-0 z-20 -mx-3 mt-4 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-slate-100/95 px-3 py-3 backdrop-blur sm:-mx-6 sm:px-6 dark:border-slate-800 dark:bg-slate-950/95">
        <Button type="submit" variant="primary" loading={saving}>Save problem &amp; tests</Button>
        <Button variant="ghost" onClick={revert}>Discard changes</Button>
        {form.dirty && <Pill tone="warn">unsaved</Pill>}
        <span className="hidden text-xs text-slate-500 lg:inline lg:flex-1">
          Saving tests creates a new test version. Runs already started keep the version they began with; later runs and submissions use the new one.
        </span>
      </div>
    </form>
  );
}
