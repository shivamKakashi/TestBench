import type { ReactNode } from 'react';

/** Sticky app header. Children are laid out left to right; use <TopBarSpacer/> to push items right. */
export function TopBar({ children }: { children: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white/90 px-3 backdrop-blur sm:gap-3 sm:px-4 dark:border-slate-800 dark:bg-slate-900/90">
      {children}
    </header>
  );
}

export const TopBarSpacer = () => <span className="flex-1" />;
