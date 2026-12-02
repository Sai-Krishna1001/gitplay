"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { OnMount } from "@monaco-editor/react";
import { Check, FileCode2, Loader2, Plus, Save, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const MonacoEditor = dynamic(() => import("@monaco-editor/react").then((mod) => mod.default), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center gap-2 text-[11.5px] text-ink-3">
      <Loader2 className="size-3.5 animate-spin" /> Loading editor…
    </div>
  ),
});

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  ts: "typescript",
  tsx: "typescript",
  js: "javascript",
  jsx: "javascript",
  json: "json",
  md: "markdown",
  css: "css",
  html: "html",
  yml: "yaml",
  yaml: "yaml",
  sh: "shell",
  gitignore: "plaintext",
  env: "plaintext",
};

function languageFor(path: string): string {
  const base = path.split("/").pop() ?? path;
  if (base === ".gitignore") return "plaintext";
  const extension = base.includes(".") ? base.split(".").pop() ?? "" : "";
  return LANGUAGE_BY_EXTENSION[extension] ?? "plaintext";
}

export function CodeEditor({
  path,
  content,
  dirty,
  onChange,
  onSave,
  onClose,
  onCreate,
  readOnly,
}: {
  path: string | null;
  content: string;
  dirty?: boolean;
  onChange: (value: string) => void;
  onSave?: (value: string) => void;
  onClose?: () => void;
  onCreate?: () => void;
  readOnly?: boolean;
}) {
  const [value, setValue] = useState(content);
  const [savedValue, setSavedValue] = useState(content);
  const [monacoReady, setMonacoReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const valueRef = useRef(content);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    import("monaco-editor").then(async (monaco) => {
      if (cancelled) return;
      const { loader } = await import("@monaco-editor/react");
      loader.config({ monaco });
      setMonacoReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    valueRef.current = content;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Monaco needs local state to reflect external working-tree edits.
    setValue(content);
    setSavedValue(content);
  }, [content, path]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const language = useMemo(() => (path ? languageFor(path) : "plaintext"), [path]);
  const isDirty = value !== savedValue;

  function commit(next: string) {
    setSaving(true);
    window.setTimeout(() => setSaving(false), 320);
    onSave?.(next);
    setSavedValue(next);
  }

  function handleChange(next: string | undefined) {
    const text = next ?? "";
    valueRef.current = text;
    setValue(text);
    if (readOnly) return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      onChange(text);
      setSavedValue(text);
    }, 550);
  }

  const handleMount: OnMount = (editor, monaco) => {
    monaco.editor.defineTheme("gitverse", {
      base: "vs-dark",
      inherit: true,
      rules: [
        { token: "comment", foreground: "6d7987", fontStyle: "italic" },
        { token: "keyword", foreground: "a78bfa" },
        { token: "string", foreground: "7dd3fc" },
        { token: "number", foreground: "f5c451" },
        { token: "type", foreground: "3ee0a1" },
        { token: "function", foreground: "6cb6ff" },
      ],
      colors: {
        "editor.background": "#080a0d",
        "editor.foreground": "#e9eff6",
        "editorLineNumber.foreground": "#3d4650",
        "editorLineNumber.activeForeground": "#a8b4c2",
        "editor.selectionBackground": "#1c3b32",
        "editor.lineHighlightBackground": "#0d1116",
        "editorCursor.foreground": "#3ee0a1",
        "editorIndentGuide.background1": "#171d25",
        "editorIndentGuide.activeBackground1": "#2d3641",
        "editorWidget.background": "#11161c",
        "editorWidget.border": "#2d3641",
        "editorSuggestWidget.background": "#11161c",
        "editorSuggestWidget.selectedBackground": "#1d242c",
        "scrollbarSlider.background": "#20273066",
        "scrollbarSlider.hoverBackground": "#2d3641aa",
      },
    });
    monaco.editor.setTheme("gitverse");
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      commit(valueRef.current);
    });
    editor.focus();
  };

  if (!path) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-inset/40 px-6 text-center">
        <div className="grid size-11 place-items-center rounded-xl border border-line bg-surface-2 text-ink-3">
          <FileCode2 className="size-5" />
        </div>
        <div>
          <p className="text-[13px] font-medium text-ink-2">No file open</p>
          <p className="mt-1 max-w-[280px] text-[11.5px] leading-relaxed text-ink-3">
            Pick a file from the explorer, or create one to start editing the working tree.
          </p>
        </div>
        {onCreate && (
          <Button size="sm" variant="secondary" onClick={onCreate}>
            <Plus /> New file
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-inset/30">
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line bg-surface/60 px-3">
        <FileCode2 className="size-3.5 shrink-0 text-ink-3" />
        <span className="truncate font-mono text-[11px] text-ink-2">{path}</span>
        {isDirty && <span className="size-1.5 shrink-0 rounded-full bg-amber" title="Unsaved changes" />}
        <Badge variant="ghost" className="hidden sm:inline-flex">
          {language}
        </Badge>
        <div className="ml-auto flex items-center gap-1">
          {saving ? (
            <span className="flex items-center gap-1 text-[10px] text-ink-3">
              <Loader2 className="size-3 animate-spin" /> saving
            </span>
          ) : isDirty ? (
            <span className="flex items-center gap-1 text-[10px] text-amber">
              <span className="size-1.5 rounded-full bg-amber" /> edited
            </span>
          ) : (
            <span className="hidden items-center gap-1 text-[10px] text-ink-3 sm:flex">
              <Check className="size-3 text-accent" /> saved
            </span>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="size-6"
            onClick={() => commit(valueRef.current)}
            title="Save to working tree (⌘S)"
            aria-label="Save file"
          >
            <Save className="size-3.5" />
          </Button>
          {onClose && (
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              onClick={onClose}
              title="Close file"
              aria-label="Close file"
            >
              <X className="size-3.5" />
            </Button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1">
        {monacoReady ? (
          <MonacoEditor
            key={path}
            value={value}
            language={language}
            theme="gitverse"
            onChange={handleChange}
            onMount={handleMount}
            options={{
              readOnly,
              domReadOnly: readOnly,
              minimap: { enabled: false },
              fontSize: 12.5,
              lineHeight: 20,
              fontFamily: "var(--font-geist-mono), ui-monospace, monospace",
              fontLigatures: false,
              scrollBeyondLastLine: false,
              renderLineHighlight: "line",
              padding: { top: 12, bottom: 24 },
              smoothScrolling: true,
              cursorBlinking: "smooth",
              cursorSmoothCaretAnimation: "on",
              automaticLayout: true,
              tabSize: 2,
              wordWrap: "on",
              overviewRulerLanes: 0,
              hideCursorInOverviewRuler: true,
              scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
              renderWhitespace: "selection",
              bracketPairColorization: { enabled: true },
              guides: { indentation: true, bracketPairs: false },
              suggest: { showWords: true },
            }}
            loading={
              <div className="flex h-full items-center justify-center gap-2 text-[11.5px] text-ink-3">
                <Loader2 className="size-3.5 animate-spin" /> Starting Monaco…
              </div>
            }
          />
        ) : (
          <div className="flex h-full items-center justify-center gap-2 text-[11.5px] text-ink-3">
            <Loader2 className="size-3.5 animate-spin" /> Loading editor engine…
          </div>
        )}
      </div>
      <div className="flex h-6 shrink-0 items-center justify-between border-t border-line bg-surface/40 px-3 font-mono text-[9px] text-ink-3">
        <span>Working tree · {path.split(".").pop()?.toUpperCase() ?? "FILE"}</span>
        <span className={cn(isDirty && "text-amber")}>{isDirty ? "unsaved" : "in sync"}</span>
      </div>
    </div>
  );
}
