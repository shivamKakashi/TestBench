import type { CandidateSummary } from '@/lib/types';
import type { Presence } from '@/components/ui/StatusDot';

/** Online, idle (no activity for 2 minutes) or disconnected. */
export function presenceOf(c: CandidateSummary, now: number): { state: Presence; label: string } {
  if (!c.connected) return { state: 'off', label: 'Disconnected' };
  if (now - c.lastActivity > 120000) return { state: 'idle', label: 'Idle' };
  return { state: 'on', label: 'Online' };
}

export const languageLabel = (languages: { id: string; label: string }[], id: string | null | undefined) =>
  languages.find((l) => l.id === id)?.label ?? id ?? '—';
