import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function EmptyState({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400', className)}>
      {children}
    </div>
  );
}
