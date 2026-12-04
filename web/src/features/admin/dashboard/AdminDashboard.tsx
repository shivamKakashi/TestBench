import { useCallback, useState } from 'react';
import { Banner } from '@/components/ui/Banner';
import { Pill } from '@/components/ui/Pill';
import { Tabs } from '@/components/ui/Tabs';
import { useToast } from '@/components/ui/Toast';
import { useBeforeUnload } from '@/hooks/useBeforeUnload';
import { useNow } from '@/hooks/useNow';
import type { SandboxStatus, SelfTestResult } from '@/lib/types';
import { MonitorTab } from '../monitor/MonitorTab';
import { ResultsTab } from '../results/ResultsTab';
import { SetupTab } from '../setup/SetupTab';
import { useProblemForm } from '../setup/useProblemForm';
import { SystemTab } from '../system/SystemTab';
import type { AdminSessionApi } from '../useAdminSession';
import { useAction } from '../useAction';
import { AdminHeader } from './AdminHeader';
import { SandboxBanner } from './SandboxBanner';
import { SessionControls } from './SessionControls';
import { ShareCard } from './ShareCard';

type AdminTab = 'monitor' | 'setup' | 'results' | 'system';

export function AdminDashboard({ admin }: { admin: AdminSessionApi }) {
  const session = admin.session!;
  const toast = useToast();
  const action = useAction();
  const [tab, setTab] = useState<AdminTab>('monitor');
  const [selected, setSelected] = useState<string | null>(null);
  const now = useNow(1000, admin.clockOffset);
  const form = useProblemForm(session, admin.emit, admin.fullVersion);
  useBeforeUnload(form.dirty);

  const recheck = action(async () => {
    const r = await admin.emit<{ sandbox: SandboxStatus }>('sandbox:check');
    admin.setSandbox(r.sandbox);
    toast(r.sandbox.ready ? 'Sandbox is ready.' : 'Sandbox is still not ready.', r.sandbox.ready ? '' : 'bad');
  });
  const runSelfTest = async () => (await admin.emit<{ results: SelfTestResult[] }>('sandbox:selftest', {}, 300000)).results;
  const openCandidate = useCallback((id: string) => { setTab('monitor'); setSelected(id); }, []);

  return (
    <div className="min-h-full">
      <AdminHeader session={session} now={now} connected={admin.connected} onLogout={admin.logout} />
      <main className="mx-auto max-w-[1600px] space-y-4 px-3 py-4 sm:px-6 sm:py-6">
        {!admin.connected && (
          <Banner tone="bad"><strong>Connection to the server lost.</strong> Reconnecting… Candidate updates will resume automatically.</Banner>
        )}
        <SandboxBanner sandbox={admin.sandbox} onRecheck={recheck} />
        <div className="grid gap-4 lg:grid-cols-2">
          <ShareCard session={session} lan={admin.lan} />
          <SessionControls session={session} queue={admin.queue} formDirty={form.dirty} emit={admin.emit} />
        </div>
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'monitor', label: 'Live monitor', badge: <span className="text-slate-400">({admin.candidateList.length}/{session.maxCandidates})</span> },
            { id: 'setup', label: 'Problem & tests', badge: form.dirty ? <Pill tone="warn">unsaved</Pill> : undefined },
            { id: 'results', label: 'Results' },
            { id: 'system', label: 'System' },
          ]}
        />
        {tab === 'monitor' && <MonitorTab admin={admin} now={now} selected={selected} onSelect={setSelected} />}
        {/* Kept mounted (just hidden) so half-typed edits survive switching tabs. */}
        <div hidden={tab !== 'setup'}><SetupTab form={form} session={session} languages={admin.languages} /></div>
        {tab === 'results' && (
          <ResultsTab session={session} candidates={admin.candidateList} languages={admin.languages} token={admin.token!} now={now} onOpen={openCandidate} />
        )}
        {tab === 'system' && (
          <SystemTab sandbox={admin.sandbox} token={admin.token!} onRecheck={recheck} runSelfTest={runSelfTest} onToken={admin.signIn} />
        )}
      </main>
    </div>
  );
}
