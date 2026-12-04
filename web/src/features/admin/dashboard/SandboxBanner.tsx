import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import type { SandboxStatus } from '@/lib/types';

/** Red banner whenever code execution is unavailable (Docker missing, stopped, image not built…). */
export function SandboxBanner({ sandbox, onRecheck }: { sandbox: SandboxStatus | null; onRecheck: () => void }) {
  if (!sandbox) return <Banner tone="info" className="flex items-center gap-2"><Spinner /> Checking the code-execution sandbox…</Banner>;
  if (sandbox.ready) return null;
  return (
    <Banner tone="bad">
      <strong>Code execution is disabled.</strong> {sandbox.message} Candidates can still join and write code, but Run and Submit will show an
      error until this is fixed. Code is never run without the sandbox.{' '}
      <Button size="sm" className="ml-1" onClick={onRecheck}>Re-check</Button>
      {sandbox.detail && <pre className="mt-2 overflow-auto text-xs whitespace-pre-wrap">{sandbox.detail}</pre>}
    </Banner>
  );
}
