import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface TabItem<T extends string> { id: T; label: ReactNode; badge?: ReactNode }

/** Horizontal tab strip; scrolls sideways on narrow screens instead of wrapping. */
export function Tabs<T extends string>({ tabs, value, onChange, className, stretch }: {
  tabs: TabItem<T>[]; value: T; onChange: (id: T) => void; className?: string; stretch?: boolean;
}) {
  return (
    <div role="tablist" className={cn('no-scrollbar flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 dark:border-slate-800', className)}>
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-t-md border-b-2 px-3 py-2.5 outline-none focus-visible:bg-slate-200/70 dark:focus-visible:bg-slate-800 text-sm font-medium whitespace-nowrap transition-colors',
              stretch && 'flex-1',
              active
                ? 'border-brand-600 text-brand-700 dark:border-brand-500 dark:text-brand-100'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200',
            )}
          >
            {t.label}
            {t.badge}
          </button>
        );
      })}
    </div>
  );
}
