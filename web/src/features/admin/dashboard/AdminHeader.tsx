import { Brand } from '@/components/layout/Brand';
import { ConnectionPill } from '@/components/layout/ConnectionPill';
import { TimerText } from '@/components/layout/TimerText';
import { TopBar, TopBarSpacer } from '@/components/layout/TopBar';
import { Button } from '@/components/ui/Button';
import { fmtClock } from '@/lib/format';
import { timeLeft } from '@/lib/timer';
import type { AdminSession } from '@/lib/types';
import { SessionStatusPill } from './SessionStatusPill';

export function AdminHeader({ session, now, connected, onLogout }: { session: AdminSession; now: number; connected: boolean; onLogout: () => void }) {
  const t = session.timer;
  const left = timeLeft(t, now);
  const text = t.status === 'ended' ? 'Ended'
    : t.status === 'lobby' ? (t.durationMin ? `${t.durationMin}:00 (not started)` : 'No limit')
      : left == null ? `${fmtClock(now - (t.startedAt ?? now))} elapsed` : fmtClock(left);
  return (
    <TopBar>
      <Brand title="Assessment Admin" hideTitleOnMobile />
      <SessionStatusPill status={t.status} />
      <span className="hidden font-mono text-sm tracking-wider text-slate-500 md:inline">{session.codeFormatted}</span>
      <TopBarSpacer />
      <ConnectionPill connected={connected} />
      <TimerText text={text} leftMs={left} title={t.status === 'live' && left == null ? 'No time limit: end the session manually' : undefined} />
      <Button size="sm" variant="ghost" onClick={onLogout}>Log out</Button>
    </TopBar>
  );
}
