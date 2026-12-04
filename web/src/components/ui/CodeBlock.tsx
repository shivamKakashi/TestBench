import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Monospace block for program input/output; shows a muted placeholder when empty. */
export function CodeBlock({ children, empty = '(empty)', className }: { children?: ReactNode; empty?: string; className?: string }) {
  const isEmpty = children === '' || children == null;
  return (
    <pre className={cn('max-h-72 overflow-auto rounded-md bg-slate-100 p-2 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words dark:bg-slate-950', className)}>
      {isEmpty ? <span className="text-slate-400">{empty}</span> : children}
    </pre>
  );
}

export function LabeledBlock({ label, children, empty }: { label: ReactNode; children?: ReactNode; empty?: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">{label}</div>
      <CodeBlock empty={empty}>{children}</CodeBlock>
    </div>
  );
}
