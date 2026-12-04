import { useState } from 'react';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Input, Label, Select } from '@/components/ui/Field';
import { Sig } from '@/lib/signature';
import type { Language, ParamType, Signature } from '@/lib/types';
import type { ProblemFormApi } from './useProblemForm';

const TypeSelect = ({ value, onChange, label }: { value: ParamType; onChange: (t: ParamType) => void; label: string }) => (
  <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as ParamType)}>
    {Sig.TYPES.map((t) => <option key={t} value={t}>{Sig.TYPE_LABELS[t]}</option>)}
  </Select>
);

/** Function name, return type and parameters, with a live starter-code preview. */
export function SignatureEditor({ form, languages }: { form: ProblemFormApi; languages: Language[] }) {
  const { sig, sigCheck } = form;
  const [previewLang, setPreviewLang] = useState('python');
  const valid: Signature | null = sigCheck.sig;
  return (
    <div className="mb-3 rounded-lg border border-brand-100 bg-brand-50/50 p-3 dark:border-slate-700 dark:bg-slate-950/40">
      <p className="mb-3 text-xs text-slate-500">Candidates only write this function. The platform reads the test input, calls the function, and prints what it returns.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="sig-name">Function name</Label>
          <Input id="sig-name" mono maxLength={40} placeholder="twoSum" spellCheck={false} value={sig.functionName} onChange={(e) => form.updateSig({ functionName: e.target.value.trim() })} />
        </div>
        <div>
          <Label>Returns</Label>
          <TypeSelect label="Return type" value={sig.returnType} onChange={(t) => form.updateSig({ returnType: t })} />
        </div>
      </div>
      <Label className="mt-3">Parameters</Label>
      <div className="space-y-2">
        {sig.params.map((p, i) => (
          <div key={i} className="flex gap-2">
            <Input aria-label={`Parameter ${i + 1} name`} mono className="min-w-0 flex-1" maxLength={40} placeholder="name" spellCheck={false} value={p.name} onChange={(e) => form.updateParam(i, { name: e.target.value.trim() })} />
            <div className="min-w-0 flex-1"><TypeSelect label={`Parameter ${i + 1} type`} value={p.type} onChange={(t) => form.updateParam(i, { type: t })} /></div>
            <Button variant="ghost" onClick={() => form.removeParam(i)} disabled={sig.params.length < 2} title="Remove parameter" aria-label="Remove parameter">✕</Button>
          </div>
        ))}
      </div>
      <Button size="sm" className="mt-2" onClick={form.addParam} disabled={sig.params.length >= Sig.MAX_PARAMS}>+ Parameter</Button>
      {sigCheck.error && <Banner tone="bad" small className="mt-3">{sigCheck.error}</Banner>}
      {valid && (
        <>
          <details className="mt-3">
            <summary className="text-sm">Starter code candidates will see</summary>
            <Select aria-label="Preview language" className="my-2 w-auto" value={previewLang} onChange={(e) => setPreviewLang(e.target.value)}>
              {languages.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </Select>
            <pre className="max-h-64 overflow-auto rounded-md bg-slate-100 p-2 font-mono text-xs dark:bg-slate-950">{Sig.stub(valid, previewLang)}</pre>
          </details>
          <details className="mt-2">
            <summary className="text-sm">Test input format for this function</summary>
            <pre className="mt-2 text-xs whitespace-pre-wrap">
              {`Each test's input lists the parameters in order:\n${Sig.describeInputFormat(valid)}\n\nThe expected output is what the function returns: numbers / text on one line, bool as true or false, arrays space-separated on one line, string[] one per line, int[][] one row per line.`}
            </pre>
          </details>
        </>
      )}
    </div>
  );
}
