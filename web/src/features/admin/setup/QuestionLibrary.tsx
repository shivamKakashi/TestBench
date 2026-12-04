import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pill } from '@/components/ui/Pill';
import type { LibrarySummary } from '@/lib/types';

interface Props {
  questions: LibrarySummary[];
  editingId: string | null;
  inSessionId: string | null | undefined;
  onLoad: (q: LibrarySummary) => void;
  onDelete: (q: LibrarySummary) => void;
  onNew: () => void;
}

/** Every saved question. A table on wide screens, stacked cards on phones. */
export function QuestionLibrary({ questions, editingId, inSessionId, onLoad, onDelete, onNew }: Props) {
  const editing = questions.find((q) => q.id === editingId);
  const mode = (q: LibrarySummary) => (q.mode === 'function' ? 'Function' : 'Full program');
  const actions = (q: LibrarySummary) => (
    <div className="flex gap-2">
      <Button size="sm" onClick={() => onLoad(q)}>Load</Button>
      <Button size="sm" variant="danger-outline" onClick={() => onDelete(q)}>Delete</Button>
    </div>
  );
  return (
    <Panel
      title="Question library"
      badge={<Pill tone={editing ? 'info' : 'neutral'} className="max-w-full truncate">{editing ? `editing: ${editing.title}` : 'form: new question (saved as a new library entry)'}</Pill>}
      actions={<Button size="sm" onClick={onNew}>+ New blank question</Button>}
    >
      <p className="mb-3 text-xs text-slate-500">
        Every question you save is kept here (in <code>data/questions</code>). Importing or writing a new question never overwrites an earlier one.
        <em> Load</em> fills the form below; click <em>Save problem &amp; tests</em> to use it in this session.
      </p>
      {!questions.length ? (
        <EmptyState>No saved questions yet. Questions are added here when you click <em>Save problem &amp; tests</em>.</EmptyState>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500 uppercase">
                <tr><th className="py-2 pr-3">Question</th><th className="pr-3">Type</th><th className="pr-3">Tests</th><th className="pr-3">Updated</th><th /></tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {questions.map((q) => (
                  <tr key={q.id}>
                    <td className="py-2 pr-3"><strong>{q.title}</strong> {q.id === inSessionId && <Pill tone="ok">in this session</Pill>}</td>
                    <td className="pr-3">{mode(q)}</td>
                    <td className="pr-3 whitespace-nowrap">{q.publicTests} public · {q.hiddenTests} hidden</td>
                    <td className="pr-3 text-xs text-slate-500">{new Date(q.updatedAt).toLocaleString()}</td>
                    <td className="py-2">{actions(q)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-2 md:hidden">
            {questions.map((q) => (
              <li key={q.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2"><strong>{q.title}</strong>{q.id === inSessionId && <Pill tone="ok">in this session</Pill>}</div>
                <div className="my-1 text-xs text-slate-500">{mode(q)} · {q.publicTests} public · {q.hiddenTests} hidden · {new Date(q.updatedAt).toLocaleString()}</div>
                {actions(q)}
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
