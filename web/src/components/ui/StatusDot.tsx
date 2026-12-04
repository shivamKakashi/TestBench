import { cn } from '@/lib/cn';

export type Presence = 'on' | 'idle' | 'off';
const COLORS: Record<Presence, string> = { on: 'bg-emerald-500', idle: 'bg-amber-400', off: 'bg-slate-400' };

export function StatusDot({ state, title }: { state: Presence; title?: string }) {
  return <span title={title} className={cn('inline-block size-2.5 shrink-0 rounded-full', COLORS[state], state === 'on' && 'shadow-[0_0_0_3px] shadow-emerald-500/25')} />;
}
