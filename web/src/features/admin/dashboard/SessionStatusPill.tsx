import { Pill } from '@/components/ui/Pill';
import type { SessionStatus } from '@/lib/types';

const MAP = { lobby: { tone: 'info', label: 'Not started' }, live: { tone: 'ok', label: 'Live' }, ended: { tone: 'bad', label: 'Ended' } } as const;

export function SessionStatusPill({ status }: { status: SessionStatus }) {
  const m = MAP[status];
  return <Pill tone={m.tone}>{m.label}</Pill>;
}
