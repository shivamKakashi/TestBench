import { useToast } from '@/components/ui/Toast';
import type { AdminSession, Language, LibrarySummary, ProblemFields, TestCase } from '@/lib/types';
import { useAction } from '../useAction';
import { ImportBox } from './ImportBox';
import { ProblemForm } from './ProblemForm';
import { QuestionLibrary } from './QuestionLibrary';
import type { ProblemFormApi } from './useProblemForm';

/** Problem & tests: library, JSON import and the editable form. */
export function SetupTab({ form, session, languages }: { form: ProblemFormApi; session: AdminSession; languages: Language[] }) {
  const toast = useToast();
  const action = useAction();

  const load = action(async (q: LibrarySummary) => {
    if (form.dirty && !confirm('Replace your unsaved changes in the form with this question?')) return;
    if (session.timer.status === 'live' && !confirm('The session is live. Loading and saving another question changes the problem for every candidate. Continue?')) return;
    const question = await form.loadQuestion(q.id);
    toast(`Loaded "${question.problem.title}". Click Save problem & tests to use it in this session.`);
  });
  const remove = action(async (q: LibrarySummary) => {
    if (!confirm(`Delete "${q.title}" from the question library? This cannot be undone. (A session that already uses it keeps its copy.)`)) return;
    await form.deleteQuestion(q.id);
    toast('Question deleted from the library.');
  });
  const blank = () => {
    if (form.dirty && !confirm('Discard your unsaved changes and start a blank question?')) return;
    form.newBlank();
    setTimeout(() => document.getElementById('f-title')?.focus(), 0);
  };
  const importQuestion = (problem: ProblemFields, tests: TestCase[]) => {
    if (form.dirty && !confirm('Replace your unsaved changes with the imported problem?')) return false;
    form.applyImport(problem, tests);
    const pub = tests.filter((t) => !t.hidden).length;
    toast(`Imported "${problem.title}"${problem.signature ? ' (function mode)' : ''} with ${pub} public and ${tests.length - pub} hidden tests. Review, then click Save.`);
    return true;
  };
  const save = action(async () => {
    const r = await form.save();
    toast(r.changed
      ? `Saved (also kept in the question library). Tests are now version ${r.version}; runs started from now on use it.`
      : 'Saved (also kept in the question library).');
  });

  return (
    <div className="space-y-4">
      <QuestionLibrary
        questions={form.library} editingId={form.libraryId} inSessionId={session.problem.libraryId}
        onLoad={load} onDelete={remove} onNew={blank}
      />
      <ImportBox onImport={importQuestion} />
      <ProblemForm form={form} languages={languages} testsVersion={session.testsVersion} onSave={save} />
    </div>
  );
}
