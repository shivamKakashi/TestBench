import { LoadingScreen } from '@/components/layout/CenterScreen';
import { useServerInfo } from '@/hooks/useServerInfo';
import { GoneScreen } from './components/GoneScreen';
import { JoinScreen } from './components/JoinScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { Workspace } from './components/Workspace';
import { useCandidateSession } from './useCandidateSession';

/** Candidate page (/): join → lobby → workspace, or "session unavailable". */
export default function CandidateApp() {
  const { info, error } = useServerInfo();
  const session = useCandidateSession(info?.languages ?? null);

  if (!info) return <LoadingScreen text={error ?? 'Connecting to the assessment server…'} />;
  if (session.phase === 'join') return <JoinScreen onJoin={session.join} />;
  if (session.phase === 'gone') return <GoneScreen message={session.goneMessage} onBack={session.backToJoin} />;
  if (!session.view) return <LoadingScreen text={session.connectError ?? 'Connecting to the assessment server…'} />;
  if (session.view.timer.status === 'lobby') return <LobbyScreen view={session.view} connected={session.connected} />;
  return <Workspace session={session} languages={info.languages} />;
}
