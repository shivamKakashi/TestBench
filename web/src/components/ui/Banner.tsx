import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { Tone } from '@/lib/verdicts';

const TONES: Record<Tone, string> = {
  ok: 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200',
  bad: 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200',
  warn: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200',
  info: 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-200',
  neutral: 'border-slate-300 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200',
};

export function Banner({ tone = 'info', children, className, small }: { tone?: Tone; children: ReactNode; className?: string; small?: boolean }) {
  return (
    <div role={tone === 'bad' ? 'alert' : undefined} className={cn('rounded-lg border px-3 py-2', small ? 'text-xs' : 'text-sm', TONES[tone], className)}>
      {children}
    </div>
  );
}
