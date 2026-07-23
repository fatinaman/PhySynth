import { useEffect, useRef } from "react";
import * as monaco from "monaco-editor/editor/editor.api";
import "monaco-editor/languages/definitions/python/register";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";

interface MonacoPythonEditorProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
}

type MonacoGlobal = typeof globalThis & {
  MonacoEnvironment?: {
    getWorker(): Worker;
  };
};

(globalThis as MonacoGlobal).MonacoEnvironment = {
  getWorker: () => new EditorWorker(),
};

monaco.editor.defineTheme("physynth-python", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "77E2C4" },
    { token: "string", foreground: "E3C58E" },
    { token: "comment", foreground: "60777A", fontStyle: "italic" },
    { token: "number", foreground: "B99BE6" },
  ],
  colors: {
    "editor.background": "#091217",
    "editor.foreground": "#C8D5D8",
    "editorLineNumber.foreground": "#3E5259",
    "editorLineNumber.activeForeground": "#78DCC1",
    "editor.selectionBackground": "#265D504D",
    "editor.inactiveSelectionBackground": "#203D3840",
    "editorCursor.foreground": "#72E1C3",
    "editorIndentGuide.background1": "#17272D",
    "editorIndentGuide.activeBackground1": "#2D4A45",
  },
});

export function MonacoPythonEditor({
  value,
  onChange,
}: MonacoPythonEditorProps): React.JSX.Element {
  const container = useRef<HTMLDivElement>(null);
  const editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (container.current === null) return;
    const instance = monaco.editor.create(container.current, {
      value,
      language: "python",
      theme: "physynth-python",
      automaticLayout: true,
      fontFamily: "Cascadia Code, Consolas, monospace",
      fontSize: 13,
      lineHeight: 21,
      minimap: { enabled: true, scale: 1 },
      padding: { top: 14, bottom: 14 },
      scrollBeyondLastLine: false,
      smoothScrolling: true,
      tabSize: 4,
      insertSpaces: true,
      renderWhitespace: "selection",
      bracketPairColorization: { enabled: true },
    });
    editor.current = instance;
    const subscription = instance.onDidChangeModelContent(() => {
      onChangeRef.current(instance.getValue());
    });
    return () => {
      subscription.dispose();
      instance.dispose();
      editor.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = editor.current;
    if (instance !== null && instance.getValue() !== value) {
      instance.setValue(value);
    }
  }, [value]);

  return <div className="monaco-python-editor" ref={container} />;
}
