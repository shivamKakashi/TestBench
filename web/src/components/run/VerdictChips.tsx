import type { TestResult } from '@/lib/types';
import { verdictInfo } from '@/lib/verdicts';
import { TONE_PILL } from '../ui/Pill';
import { cn } from '@/lib/cn';

/** Compact per-test strip: ✓ / WA / TLE … */
export function VerdictChips({ results }: { results: TestResult[] }) {
  if (!results.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {results.map((r, i) => {
        const v = verdictInfo(r.verdict);
        return (
          <span key={i} title={`${r.label}: ${v.label}`} className={cn('min-w-6 rounded px-1 text-center font-mono text-[10px] leading-5 font-semibold', TONE_PILL[v.tone])}>
            {v.short}
          </span>
        );
      })}
    </span>
  );
}
