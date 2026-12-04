import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** A styled <details>: keeps native keyboard support and remembers nothing on purpose. */
export function Disclosure({ summary, children, defaultOpen, className, bodyClassName }: {
  summary: ReactNode; children: ReactNode; defaultOpen?: boolean; className?: string; bodyClassName?: string;
}) {
  return (
    <details open={defaultOpen} className={cn('group rounded-lg border border-slate-200 dark:border-slate-800', className)}>
      <summary className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm select-none">{summary}</summary>
      <div className={cn('border-t border-slate-200 px-3 py-2 dark:border-slate-800', bodyClassName)}>{children}</div>
    </details>
  );
}
