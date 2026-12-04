import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CenterScreen } from '@/components/layout/CenterScreen';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input } from '@/components/ui/Field';
import { formatSessionCode } from '@/lib/format';

export function JoinScreen({ onJoin }: { onJoin: (code: string, name: string, rejoinKey?: string) => Promise<void> }) {
  const [params] = useSearchParams();
  const [code, setCode] = useState(() => formatSessionCode(params.get('code') ?? ''));
  const [name, setName] = useState('');
  const [rejoinKey, setRejoinKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const raw = code.replace(/-/g, '');
    if (raw.length !== 12) return setError('The session code has 12 characters (XXXX-XXXX-XXXX).');
    if (!name.trim()) return setError('Please enter your name.');
    setBusy(true);
    try { await onJoin(raw, name.trim(), rejoinKey.trim()); } catch (ex) { setError((ex as Error).message); } finally { setBusy(false); }
  };

  return (
    <CenterScreen brand="Coding Assessment">
      <Card className="p-5 sm:p-6">
        <form onSubmit={submit} noValidate autoComplete="off">
          <h1 className="text-xl font-semibold">Join the assessment</h1>
          <p className="mb-5 text-sm text-slate-500 dark:text-slate-400">Enter the session code shown by the admin and your name.</p>
          <Field label="Session code" htmlFor="join-code">
            <Input
              id="join-code" mono value={code} onChange={(e) => setCode(formatSessionCode(e.target.value))}
              placeholder="XXXX-XXXX-XXXX" maxLength={14} autoCapitalize="characters" spellCheck={false}
              className="h-12 text-center text-lg tracking-[0.15em]"
            />
          </Field>
          <Field label="Your name" hint="(shown to the admin)" htmlFor="join-name">
            <Input id="join-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="name" />
          </Field>
          <details className="mb-4">
            <summary className="text-sm text-slate-500 dark:text-slate-400">Rejoining from another device?</summary>
            <Field label="Rejoin key" hint="(6 characters, shown in your header earlier)" htmlFor="join-rejoin" className="mt-2">
              <Input id="join-rejoin" mono value={rejoinKey} onChange={(e) => setRejoinKey(e.target.value)} maxLength={8} autoCapitalize="characters" spellCheck={false} />
            </Field>
          </details>
          {error && <Banner tone="bad" className="mb-4">{error}</Banner>}
          <Button type="submit" variant="primary" block loading={busy}>{busy ? 'Joining…' : 'Join'}</Button>
        </form>
      </Card>
    </CenterScreen>
  );
}
