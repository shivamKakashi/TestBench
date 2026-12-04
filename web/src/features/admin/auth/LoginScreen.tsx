import { useState, type FormEvent } from 'react';
import { CenterScreen } from '@/components/layout/CenterScreen';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input } from '@/components/ui/Field';
import { api } from '@/lib/api';
import type { ServerInfo } from '@/lib/types';

type Submit = (e: FormEvent) => Promise<void>;

function useSubmit(action: () => Promise<void>) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit: Submit = async (e) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try { await action(); } catch (ex) { setError((ex as Error).message); } finally { setBusy(false); }
  };
  return { error, setError, busy, submit };
}

function LoginForm({ onToken }: { onToken: (t: string) => void }) {
  const [pin, setPin] = useState('');
  const { error, busy, submit } = useSubmit(async () => {
    const r = await api<{ token: string }>('/api/admin/login', { method: 'POST', body: { pin } });
    onToken(r.token);
  });
  return (
    <form onSubmit={submit} autoComplete="off">
      <h1 className="mb-4 text-xl font-semibold">Admin login</h1>
      <Field label="Admin PIN" htmlFor="login-pin">
        <Input id="login-pin" type="password" autoFocus autoComplete="current-password" required value={pin} onChange={(e) => setPin(e.target.value)} />
      </Field>
      {error && <Banner tone="bad" className="mb-3">{error}</Banner>}
      <Button type="submit" variant="primary" block loading={busy}>Log in</Button>
      <p className="mt-3 text-xs text-slate-500">Forgot the PIN? On the host computer run <code>npm run set-pin</code>.</p>
    </form>
  );
}

function SetupForm({ onToken }: { onToken: (t: string) => void }) {
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const { error, busy, submit } = useSubmit(async () => {
    if (pin !== pin2) throw new Error('The PINs do not match.');
    const r = await api<{ token: string }>('/api/admin/setup-pin', { method: 'POST', body: { pin } });
    onToken(r.token);
  });
  return (
    <form onSubmit={submit} autoComplete="off">
      <h1 className="text-xl font-semibold">Set an admin PIN</h1>
      <p className="mb-4 text-sm text-slate-500">This PIN protects the admin dashboard. It is separate from the session code you give candidates.</p>
      <Field label="New PIN" hint="(4–32 characters)" htmlFor="setup-pin">
        <Input id="setup-pin" type="password" autoFocus autoComplete="new-password" required minLength={4} maxLength={32} value={pin} onChange={(e) => setPin(e.target.value)} />
      </Field>
      <Field label="Repeat PIN" htmlFor="setup-pin2">
        <Input id="setup-pin2" type="password" autoComplete="new-password" required value={pin2} onChange={(e) => setPin2(e.target.value)} />
      </Field>
      {error && <Banner tone="bad" className="mb-3">{error}</Banner>}
      <Button type="submit" variant="primary" block loading={busy}>Save PIN and continue</Button>
    </form>
  );
}

/** Login when a PIN exists; first-time PIN setup only on the host computer itself. */
export function LoginScreen({ info, onToken }: { info: ServerInfo; onToken: (t: string) => void }) {
  return (
    <CenterScreen brand="Assessment Admin">
      <Card className="p-5 sm:p-6">
        {info.hasPin ? <LoginForm onToken={onToken} />
          : info.isLocal ? <SetupForm onToken={onToken} />
            : (
              <div className="space-y-2">
                <h1 className="text-xl font-semibold">Admin PIN not set</h1>
                {info.hosting && info.hosting !== 'lan' ? (
                  <p className="text-sm">
                    For safety the first PIN must be set from the server&apos;s terminal{info.hosting === 'codespaces' ? ' (the Codespace terminal)' : ''}:
                    run <code>npm run set-pin</code> there, then reload this page.
                  </p>
                ) : (
                  <p className="text-sm">
                    For safety the first PIN can only be set on the host computer. Either open <code>http://localhost:{info.port}/admin</code> on
                    that computer, or run <code>npm run set-pin</code> in its terminal, then reload this page.
                  </p>
                )}
              </div>
            )}
      </Card>
    </CenterScreen>
  );
}
