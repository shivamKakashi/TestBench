import { useEffect } from 'react';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import type { AdminSessionApi } from '../useAdminSession';
import { languageLabel } from '../presence';
import { useAction } from '../useAction';
import { CandidateCard } from './CandidateCard';
import { CandidateDetail } from './CandidateDetail';

interface Props {
  admin: AdminSessionApi;
  now: number;
  selected: string | null;
  onSelect: (id: string | null) => void;
}

export function MonitorTab({ admin, now, selected, onSelect }: Props) {
  const { candidateList, candidates, codes, runsByCand, session, languages, loadRuns, emit, fullVersion } = admin;
  const toast = useToast();
  const action = useAction();
  const label = (id: string) => languageLabel(languages, id);
  const current = selected ? candidates[selected] : undefined;

  // Load the selected candidate's runs (again after a reconnect, which clears them).
  useEffect(() => {
    if (selected) loadRuns(selected).catch((ex: Error) => toast(ex.message, 'bad'));
  }, [selected, fullVersion, loadRuns, toast]);
  // Close the detail when that candidate leaves.
  useEffect(() => { if (selected && !current) onSelect(null); }, [selected, current, onSelect]);

  const remove = action(async () => {
    if (!current || !confirm(`Remove ${current.name} from the session? Their code and results are deleted and they are signed out. This frees a seat.`)) return;
    await emit('candidate:remove', { candidateId: current.id });
    toast(`${current.name} removed.`);
  });

  if (!candidateList.length) {
    return (
      <EmptyState>
        <strong>No candidates yet.</strong><br />Share the address and session code above. Candidates appear here as soon as they join.
      </EmptyState>
    );
  }
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {candidateList.map((c) => (
          <CandidateCard
            key={c.id} candidate={c} code={codes[c.id]?.code ?? ''} languageLabel={label(c.language)} now={now}
            selected={c.id === selected} onSelect={() => onSelect(c.id)}
          />
        ))}
      </div>
      {current && session && (
        <CandidateDetail
          candidate={current} code={codes[current.id]} runs={runsByCand[current.id]} now={now}
          testsVersion={session.testsVersion} languageLabel={label} onClose={() => onSelect(null)} onRemove={remove}
        />
      )}
    </>
  );
}
