import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { copyText } from '@/lib/format';
import type { AdminSession, LanAddress } from '@/lib/types';

/** Session code and the LAN address(es) candidates should open. */
export function ShareCard({ session, lan }: { session: AdminSession; lan: LanAddress[] }) {
  const toast = useToast();
  const real = lan.filter((a) => !a.virtual);
  const shown = real.length ? real : lan;
  const others = real.length ? lan.filter((a) => a.virtual) : [];
  return (
    <Panel
      title="Share with candidates"
      actions={<Button size="sm" onClick={() => copyText(session.codeFormatted).then(() => toast('Session code copied.'))}>Copy code</Button>}
    >
      <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-start">
        <div>
          <div className="text-xs text-slate-500">Session code</div>
          <div className="font-mono text-2xl font-bold tracking-wider break-all text-brand-700 sm:text-3xl dark:text-brand-100">{session.codeFormatted}</div>
        </div>
        <div className="min-w-0">
          <div className="text-xs text-slate-500">{shown.some((a) => a.public) ? 'Candidates open this address:' : 'Candidates open this address on the same Wi-Fi:'}</div>
          {shown.length ? shown.map((a) => (
            <div key={a.url} className="mt-1 flex flex-wrap items-baseline gap-2">
              <span className="font-mono text-base font-semibold break-all">{a.url}</span>
              <span className="text-xs text-slate-500">{a.iface}</span>
            </div>
          )) : <Banner tone="warn" small className="mt-1">No network address found. Connect this computer to the Wi-Fi network, then reload.</Banner>}
          {others.length > 0 && (
            <details className="mt-1 text-xs text-slate-500">
              <summary>Other adapters</summary>
              {others.map((a) => <div key={a.url} className="font-mono">{a.url} ({a.iface})</div>)}
            </details>
          )}
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Candidates type the address into their browser, then enter the session code and their name. Up to {session.maxCandidates} candidates.
      </p>
    </Panel>
  );
}
