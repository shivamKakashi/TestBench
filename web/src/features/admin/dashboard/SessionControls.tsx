import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { Input, Label } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { timeOf } from '@/lib/format';
import type { AdminSession, QueueInfo } from '@/lib/types';
import { useAction } from '../useAction';
import { SessionStatusPill } from './SessionStatusPill';

interface Props {
  session: AdminSession;
  queue: QueueInfo | null;
  formDirty: boolean;
  emit: (event: string, payload?: unknown) => Promise<unknown>;
}

/** Start / end the session, set the timer, create a new session. */
export function SessionControls({ session, queue, formDirty, emit }: Props) {
  const toast = useToast();
  const action = useAction();
  const [minutes, setMinutes] = useState('');
  const t = session.timer;
  const ended = t.status === 'ended';

  const start = action(async () => {
    if (formDirty && !confirm('You have unsaved problem/test changes. Start anyway with the last saved version?')) return;
    // An empty box keeps the timer already set with "Set timer" (undefined is not sent).
    const mins = minutes.trim() ? Number(minutes) : undefined;
    const effective = mins ?? t.durationMin;
    if (!confirm(`Start the session now${effective ? ` with a ${effective}-minute timer` : ' with no time limit'}? The problem will be shown to all candidates.`)) return;
    await emit('session:start', { durationMin: mins });
    setMinutes('');
    toast('Session started.');
  });
  const end = action(async () => {
    if (!confirm('End the session for everyone? Candidates will no longer be able to edit, run or submit.')) return;
    await emit('session:end');
    toast('Session ended.');
  });
  const setTimer = action(async () => {
    const v = Number(minutes);
    if (!v || v < 1) { toast('Enter a number of minutes (1 or more).', 'bad'); return; }
    await emit('timer:set', { minutes: v });
    setMinutes('');
    toast(t.status === 'live' ? `Timer set: ${v} minutes remaining.` : `Timer set to ${v} minutes.`);
  });
  const clearTimer = action(async () => {
    if (t.status === 'live' && t.endsAt && !confirm('Remove the time limit? You will need to end the session manually.')) return;
    await emit('timer:set', { minutes: null });
    toast('Timer removed.');
  });
  const addFive = action(async () => { await emit('timer:add', { minutes: 5 }); toast('Added 5 minutes.'); });
  const newSession = action(async () => {
    if (t.status === 'live') { toast('End the current session first.', 'bad'); return; }
    if (!confirm('Create a new session? A new session code is generated, all current candidates are signed out, and the current session is archived in the data/archive folder.')) return;
    const keep = confirm('Keep the current problem and test cases for the new session?\n\nOK = keep them · Cancel = start with an empty problem');
    await emit('session:create', { keepProblem: keep });
    toast('New session created.');
  });

  const description = {
    lobby: 'Candidates can join now and wait in the lobby. The problem is revealed when you start.',
    live: `Started ${timeOf(t.startedAt)}. Candidates can edit, run and submit.`,
    ended: `Ended ${timeOf(t.endedAt)} ${t.endReason === 'timer' ? '(timer expired)' : '(ended by admin)'}. Editing and submissions are closed. Results remain available. Use New session to run another assessment.`,
  }[t.status];
  const timerHelp = t.status === 'lobby'
    ? (t.durationMin ? `Timer: ${t.durationMin} min, starts counting when you press Start.` : 'No timer: you will end the session manually.')
    : t.status === 'live'
      ? (t.endsAt ? 'When the timer reaches 0 the session ends automatically (same as pressing End): edits, runs and submissions stop and each candidate\'s latest submission is final.' : 'No timer running — end the session manually.')
      : '';
  const queueText = queue && (queue.active || queue.waiting) ? `Executing ${queue.active}/${queue.max}${queue.waiting ? `, ${queue.waiting} waiting` : ''}` : '';

  return (
    <Panel title="Session" badge={<SessionStatusPill status={t.status} />} actions={queueText && <span className="text-xs text-slate-500">{queueText}</span>}>
      <p className="text-sm text-slate-500">{description}</p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="w-full sm:w-40">
          <Label htmlFor="timer-min">{t.status === 'live' ? 'Minutes remaining' : 'Timer (minutes)'}</Label>
          <Input
            id="timer-min" type="number" min={1} max={1440} disabled={ended}
            placeholder={t.status === 'lobby' && t.durationMin ? String(t.durationMin) : 'No limit'}
            value={minutes} onChange={(e) => setMinutes(e.target.value)}
          />
        </div>
        <Button onClick={setTimer} disabled={ended}>Set timer</Button>
        {t.status === 'live' && t.endsAt && <Button onClick={addFive}>+5 min</Button>}
        <Button variant="ghost" onClick={clearTimer} disabled={ended}>No limit</Button>
      </div>
      {timerHelp && <p className="mt-2 text-xs text-slate-500">{timerHelp}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {t.status === 'lobby' && <Button variant="success" onClick={start}>▶ Start session</Button>}
        {t.status === 'live' && <Button variant="danger" onClick={end}>■ End session</Button>}
        <span className="flex-1" />
        <Button onClick={newSession}>New session…</Button>
      </div>
    </Panel>
  );
}
