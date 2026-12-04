import { cn } from '@/lib/cn';

export function Brand({ title, className, hideTitleOnMobile }: { title?: string; className?: string; hideTitleOnMobile?: boolean }) {
  return (
    <div className={cn('flex min-w-0 items-center gap-2 font-semibold', className)}>
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-600 font-mono text-xs font-bold text-white">&lt;/&gt;</span>
      {title && <span className={cn('truncate', hideTitleOnMobile && 'hidden sm:inline')}>{title}</span>}
    </div>
  );
}
