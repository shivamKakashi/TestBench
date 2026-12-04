import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { Spinner } from '@/components/ui/Spinner';
import type { Language } from '@/lib/types';

interface Props {
  languages: Language[];
  lang: string;
  onLanguage: (id: string) => void;
  onReset: () => void;
  onRun: () => void;
  onSubmit: () => void;
  locked: boolean;
  canRun: boolean;
  running: boolean;
}

export function EditorToolbar({ languages, lang, onLanguage, onReset, onRun, onSubmit, locked, canRun, running }: Props) {
  return (
    <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
      <Select aria-label="Language" value={lang} onChange={(e) => onLanguage(e.target.value)} disabled={locked} className="h-9 w-auto min-w-0 flex-1 sm:max-w-52 sm:flex-none">
        {languages.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
      </Select>
      <Button size="sm" variant="ghost" onClick={onReset} disabled={locked} title="Replace your code for this language with the starter template">Reset</Button>
      <span className="hidden flex-1 sm:block" />
      <Button size="sm" onClick={onRun} disabled={!canRun} title="Run against the public sample tests (Ctrl+Enter)">
        {running ? <><Spinner /> Running…</> : <>▶ Run <kbd className="hidden sm:inline">Ctrl ↵</kbd></>}
      </Button>
      <Button size="sm" variant="success" onClick={onSubmit} disabled={!canRun} title="Grade against sample and hidden tests (Ctrl+Shift+Enter)">Submit</Button>
    </div>
  );
}
