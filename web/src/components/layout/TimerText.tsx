import { cn } from '@/lib/cn';

/** Countdown text: amber under 5 minutes, red and pulsing under 1 minute. */
export function TimerText({ text, leftMs, title }: { text: string; leftMs?: number | null; title?: string }) {
  const critical = leftMs != null && leftMs <= 60000;
  const low = leftMs != null && !critical && leftMs <= 5 * 60000;
  return (
    <span
      title={title}
      className={cn(
        'rounded-md px-2 py-1 font-mono text-sm font-semibold whitespace-nowrap tabular-nums',
        critical ? 'animate-pulse bg-rose-600 text-white' : low ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-100' : 'bg-slate-100 dark:bg-slate-800',
      )}
    >
      {text}
    </span>
  );
}
