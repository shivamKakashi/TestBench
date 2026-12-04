import { useMemo, useRef } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { Prec, type Extension } from '@codemirror/state';
import { keymap, EditorView } from '@codemirror/view';
import { indentUnit } from '@codemirror/language';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { usePrefersDark } from '@/hooks/usePrefersDark';

const LANGUAGE_EXT: Record<string, () => Extension> = {
  c: () => cpp(), cpp: () => cpp(), java: () => java(), javascript: () => javascript(), python: () => python(),
};

export interface CodeEditorProps {
  value: string;
  language: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  /** Ctrl/Cmd+Enter */
  onRun?: () => void;
  /** Ctrl/Cmd+Shift+Enter */
  onSubmit?: () => void;
  className?: string;
  minimal?: boolean;
}

/** CodeMirror 6 editor with language highlighting, 4-space indent and run/submit shortcuts. */
export function CodeEditor({ value, language, onChange, readOnly, onRun, onSubmit, className, minimal }: CodeEditorProps) {
  const dark = usePrefersDark();
  // Keep the latest callbacks without rebuilding the extensions on every render.
  const handlers = useRef({ onRun, onSubmit });
  handlers.current = { onRun, onSubmit };

  const extensions = useMemo(() => [
    LANGUAGE_EXT[language]?.() ?? [],
    indentUnit.of('    '),
    EditorView.lineWrapping,
    Prec.highest(keymap.of([
      { key: 'Mod-Enter', run: () => { handlers.current.onRun?.(); return true; } },
      { key: 'Mod-Shift-Enter', run: () => { handlers.current.onSubmit?.(); return true; } },
    ])),
  ], [language]);

  return (
    <CodeMirror
      className={className}
      value={value}
      height="100%"
      theme={dark ? 'dark' : 'light'}
      extensions={extensions}
      readOnly={readOnly}
      editable={!readOnly}
      onChange={onChange}
      basicSetup={{ tabSize: 4, foldGutter: !minimal, highlightActiveLine: !readOnly, autocompletion: !readOnly }}
    />
  );
}
