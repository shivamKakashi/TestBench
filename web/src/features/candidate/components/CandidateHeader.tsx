import { Brand } from '@/components/layout/Brand';
import { ConnectionPill } from '@/components/layout/ConnectionPill';
import { TimerText } from '@/components/layout/TimerText';
import { TopBar, TopBarSpacer } from '@/components/layout/TopBar';
import { Pill } from '@/components/ui/Pill';
import { fmtClock } from '@/lib/format';
import { timeLeft } from '@/lib/timer';
import { cn } from '@/lib/cn';
import type { CandidateState } from '@/lib/types';
import type { SaveStatus } from '../useCandidateSession';

export function CandidateHeader({ view, now, connected, save }: { view: CandidateState; now: number; connected: boolean; save: SaveStatus }) {
  const t = view.timer;
  const left = timeLeft(t, now);
  const timerText = t.status === 'ended' ? 'Ended' : left == null ? 'No limit' : left > 0 ? fmtClock(left) : "Time's up";
  return (
    <TopBar>
      <Brand title={view.problem?.title || 'Assessment'} hideTitleOnMobile className="max-w-[30%] lg:max-w-sm" />
      {t.status === 'ended' ? <Pill tone="bad">Ended</Pill> : <Pill tone="ok">Live</Pill>}
      <TopBarSpacer />
      <span
        aria-live="polite"
        className={cn('hidden truncate text-xs md:inline', save.tone === 'warn' ? 'text-amber-600' : save.tone === 'bad' ? 'text-rose-600' : 'text-slate-500')}
      >
        {save.text}
      </span>
      <ConnectionPill
        connected={connected} onLabel="Connected" offLabel="Reconnecting…"
        title={connected ? 'Live connection to the server' : 'Connection lost. Keep working — your code is saved on this device and will sync when the connection returns.'}
      />
      <TimerText
        text={timerText} leftMs={left}
        title={left == null ? 'The admin has not set a time limit. The admin will end the session manually.' : 'When this reaches 00:00 the session ends automatically and your latest submission counts.'}
      />
      <span className="hidden text-sm xl:inline">
        <strong>{view.me.name}</strong> <span className="text-slate-500">· key</span> <span className="font-mono">{view.me.rejoinKey}</span>
      </span>
    </TopBar>
  );
}
