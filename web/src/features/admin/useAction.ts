import { useCallback } from 'react';
import { useToast } from '@/components/ui/Toast';

/** Wrap an async handler so any error becomes a red toast instead of an unhandled rejection. */
export function useAction() {
  const toast = useToast();
  return useCallback(<A extends unknown[]>(fn: (...args: A) => Promise<unknown> | unknown) =>
    async (...args: A) => {
      try { await fn(...args); } catch (ex) { toast((ex as Error).message, 'bad'); }
    }, [toast]);
}
