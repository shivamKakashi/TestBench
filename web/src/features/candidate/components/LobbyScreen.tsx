import { CenterScreen } from '@/components/layout/CenterScreen';
import { Banner } from '@/components/ui/Banner';
import { Card } from '@/components/ui/Card';
import { Pill } from '@/components/ui/Pill';
import { Spinner } from '@/components/ui/Spinner';
import type { CandidateState } from '@/lib/types';

export function LobbyScreen({ view, connected }: { view: CandidateState; connected: boolean }) {
  const mins = view.timer.durationMin;
  return (
    <CenterScreen>
      <Card className="space-y-4 p-6 text-center">
        <Pill tone="info">You're in</Pill>
        <h1 className="text-2xl font-semibold">Hi {view.me.name} 👋</h1>
        <p className="text-slate-500 dark:text-slate-400">Waiting for the admin to start the assessment. The problem will appear here automatically — keep this page open.</p>
        <p className="flex items-center justify-center gap-2 text-sm"><Spinner /> Waiting to start…</p>
        <p className="text-sm text-slate-500">{mins ? `Time allowed once started: ${mins} minutes.` : 'No time limit has been set.'}</p>
        <Banner tone="info" small>
          Your rejoin key is <strong className="font-mono">{view.me.rejoinKey}</strong>. Use it with your name if you need to switch devices.
        </Banner>
        {!connected && <Banner tone="warn">Connection lost — reconnecting…</Banner>}
      </Card>
    </CenterScreen>
  );
}
