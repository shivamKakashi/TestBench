import { Pill } from '../ui/Pill';
import { StatusDot } from '../ui/StatusDot';

export function ConnectionPill({ connected, onLabel = 'Live', offLabel = 'Offline', title }: {
  connected: boolean; onLabel?: string; offLabel?: string; title?: string;
}) {
  return (
    <Pill tone={connected ? 'ok' : 'bad'} title={title}>
      <StatusDot state={connected ? 'on' : 'off'} />
      <span className="hidden sm:inline">{connected ? onLabel : offLabel}</span>
    </Pill>
  );
}
