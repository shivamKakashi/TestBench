import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Card } from '../ui/Card';
import { Spinner } from '../ui/Spinner';
import { Brand } from './Brand';

/** Full-height page with a single centered column (login, join, lobby…). */
export function CenterScreen({ children, brand, className }: { children: ReactNode; brand?: string; className?: string }) {
  return (
    <main className="flex min-h-full items-center justify-center p-4 sm:p-6">
      <div className={cn('w-full max-w-md space-y-4', className)}>
        {brand && <Brand title={brand} className="justify-center text-lg" />}
        {children}
      </div>
    </main>
  );
}

export function LoadingScreen({ text }: { text: string }) {
  return (
    <CenterScreen>
      <Card className="flex items-center justify-center gap-3 p-6 text-sm text-slate-600 dark:text-slate-300">
        <Spinner /> {text}
      </Card>
    </CenterScreen>
  );
}
