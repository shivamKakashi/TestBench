import { useState, type FormEvent } from 'react';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { Field, Input } from '@/components/ui/Field';
import { Pill } from '@/components/ui/Pill';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { timeOf } from '@/lib/format';
import type { SandboxStatus, SelfTestResult } from '@/lib/types';
import { useAction } from '../useAction';

interface Props {
  sandbox: SandboxStatus | null;
  token: string;
  onRecheck: () => void;
  runSelfTest: () => Promise<SelfTestResult[]>;
  onToken: (t: string) => void;
}

function SelfTest({ runSelfTest }: { runSelfTest: Props['runSelfTest'] }) {
  const [state, setState] = useState<{ busy: boolean; results?: SelfTestResult[]; error?: string }>({ busy: false });
  const start = async () => {
    setState({ busy: true });
    try { setState({ busy: false, results: await runSelfTest() }); } catch (ex) { setState({ busy: false, error: (ex as Error).message }); }
  };
  return (
    <>
      <Button onClick={start} disabled={state.busy}>Run self-test (all languages)</Button>
      {state.busy && <p className="flex items-center gap-2 text-sm"><Spinner /> Compiling and running a test program in every language… (first run can take a minute)</p>}
      {state.error && <Banner tone="bad">{state.error}</Banner>}
      {state.results && (
        <div className="space-y-2">
          {state.results.map((x) => (
            <details key={x.label} open={!x.ok} className="rounded-lg border border-slate-200 dark:border-slate-800">
              <summary className="flex items-center gap-2 px-3 py-2 text-sm">
                <Pill tone={x.ok ? 'ok' : 'bad'}>{x.ok ? 'OK' : 'FAILED'}</Pill><strong>{x.label}</strong><span className="text-xs text-slate-500">{x.totalMs} ms</span>
              </summary>
              <div className="border-t border-slate-200 p-2 dark:border-slate-800"><CodeBlock>{x.detail}</CodeBlock></div>
            </details>
          ))}
        </div>
      )}
    </>
  );
}

function ChangePin({ token, onToken }: { token: string; onToken: (t: string) => void }) {
  const toast = useToast();
  const action = useAction();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const submit = action(async (e: FormEvent) => {
    e.preventDefault();
    const r = await api<{ token: string }>('/api/admin/change-pin', { method: 'POST', token, body: { current, next } });
    setCurrent(''); setNext('');
    onToken(r.token);
    toast('PIN changed. Other admin browsers were signed out.');
  });
  return (
    <form onSubmit={submit} autoComplete="off">
      <Field label="Current PIN" htmlFor="pin-cur"><Input id="pin-cur" type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
      <Field label="New PIN" htmlFor="pin-new"><Input id="pin-new" type="password" minLength={4} maxLength={32} required value={next} onChange={(e) => setNext(e.target.value)} /></Field>
      <Button type="submit">Change PIN</Button>
    </form>
  );
}

export function SystemTab({ sandbox, token, onRecheck, runSelfTest, onToken }: Props) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Code execution sandbox" bodyClassName="space-y-3">
        {sandbox && (
          <>
            <Banner tone={sandbox.ready ? 'ok' : 'bad'}>{sandbox.message}</Banner>
            <p className="text-xs text-slate-500">Engine: <code>{sandbox.cli}</code> · Image: <code>{sandbox.image}</code> · Checked {timeOf(sandbox.checkedAt)}</p>
            <p className="text-xs text-slate-500">
              Each compile and each test runs in a fresh container: no network, read-only filesystem, non-root user, all capabilities dropped,
              limited CPU, memory, processes and file size. The container is deleted afterwards.
            </p>
          </>
        )}
        <div className="flex flex-wrap gap-2"><Button onClick={onRecheck}>Re-check</Button></div>
        <SelfTest runSelfTest={runSelfTest} />
      </Panel>
      <Panel title="Change admin PIN"><ChangePin token={token} onToken={onToken} /></Panel>
    </div>
  );
}
