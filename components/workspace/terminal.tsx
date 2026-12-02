"use client";

import { useEffect, useRef } from "react";
import type { Terminal as XTerm } from "@xterm/xterm";
import type { FitAddon as XFitAddon } from "@xterm/addon-fit";
import type { CommandResult, InteractivePrompt, Tone } from "@/lib/git-engine/types";
import { GIT_SUBCOMMANDS } from "@/lib/git-engine/engine";

const ANSI: Record<Tone, string> = {
  default: "\x1b[0m",
  muted: "\x1b[38;5;245m",
  success: "\x1b[38;5;114m",
  error: "\x1b[38;5;203m",
  warning: "\x1b[38;5;221m",
  accent: "\x1b[38;5;79m",
  info: "\x1b[38;5;111m",
};

const RESET = "\x1b[0m";
const DIM = "\x1b[2m";
const BOLD = "\x1b[1m";
const PROMPT_COLOR = "\x1b[38;5;79m";
const PATH_COLOR = "\x1b[38;5;111m";

const SHELL_COMMANDS = ["help", "ls", "cat", "echo", "touch", "pwd", "whoami", "date", "history", "clear", "open"];

export interface TerminalProps {
  prompt: string;
  path: string;
  history: string[];
  completions: string[];
  socketKey: string;
  onCommand: (input: string) => CommandResult;
  onInteractive?: (prompt: InteractivePrompt) => void;
  className?: string;
}

export function Terminal({
  prompt,
  path,
  history,
  completions,
  socketKey,
  onCommand,
  onInteractive,
  className,
}: TerminalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<XTerm | null>(null);
  const fitRef = useRef<XFitAddon | null>(null);
  const bufferRef = useRef("");
  const cursorRef = useRef(0);
  const historyRef = useRef<string[]>([]);
  const historyIndexRef = useRef(-1);
  const onCommandRef = useRef(onCommand);
  const onInteractiveRef = useRef(onInteractive);
  const promptRef = useRef(prompt);
  const pathRef = useRef(path);
  const completionsRef = useRef(completions);
  const initializedRef = useRef(false);

  useEffect(() => {
    onCommandRef.current = onCommand;
    onInteractiveRef.current = onInteractive;
    promptRef.current = prompt;
    pathRef.current = path;
    completionsRef.current = completions;
  }, [completions, onCommand, onInteractive, path, prompt]);

  function writePrompt(term: XTerm) {
    term.write(
      `${PROMPT_COLOR}${promptRef.current}${RESET} ${PATH_COLOR}${pathRef.current}${RESET} ${BOLD}❯${RESET} `,
    );
  }

  useEffect(() => {
    const container = containerRef.current;
    if (!container || initializedRef.current) return;
    initializedRef.current = true;
    let disposed = false;
    let disposables: { dispose: () => void }[] = [];

    (async () => {
      const [{ Terminal: XTermClass }, { FitAddon: FitAddonClass }] = await Promise.all([
        import("@xterm/xterm"),
        import("@xterm/addon-fit"),
      ]);
      if (disposed || !containerRef.current) return;

      const term = new XTermClass({
        allowProposedApi: true,
        cursorBlink: true,
        cursorStyle: "bar",
        fontFamily: "var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace",
        fontSize: 12.5,
        lineHeight: 1.45,
        letterSpacing: 0.1,
        scrollback: 2000,
        convertEol: true,
        theme: {
          background: "#080a0d",
          foreground: "#e9eff6",
          cursor: "#3ee0a1",
          cursorAccent: "#04150f",
          selectionBackground: "rgba(62,224,161,0.24)",
          black: "#0d1116",
          red: "#ff7a7a",
          green: "#3ee0a1",
          yellow: "#f5c451",
          blue: "#6cb6ff",
          magenta: "#a78bfa",
          cyan: "#7dd3fc",
          white: "#e9eff6",
          brightBlack: "#6d7987",
          brightRed: "#ff9c9c",
          brightGreen: "#58ebb4",
          brightYellow: "#ffd97a",
          brightBlue: "#9bd0ff",
          brightMagenta: "#c4b5fd",
          brightCyan: "#bae6fd",
          brightWhite: "#ffffff",
        },
      });
      const fit = new FitAddonClass();
      term.loadAddon(fit);
      term.open(containerRef.current);
      fit.fit();
      termRef.current = term;
      fitRef.current = fit;
      historyRef.current = [...history];

      term.writeln(`\x1b[38;5;79mGitVerse shell\x1b[0m \x1b[2m— a real Git simulation. Nothing here touches your files.\x1b[0m`);
      term.writeln(
        `\x1b[2mType \x1b[0m\x1b[38;5;79mhelp\x1b[0m\x1b[2m for shell commands, or any git command. Tab completes, ↑ recalls history.\x1b[0m`,
      );
      term.writeln("");
      writePrompt(term);

      function redrawInput() {
        const buffer = bufferRef.current;
        // Move to start of input line and clear the rest of the visible line.
        term.write(`\r\x1b[2K`);
        writePrompt(term);
        term.write(buffer);
        const overflow = buffer.length - cursorRef.current;
        if (overflow > 0) term.write(`\x1b[${overflow}D`);
      }

      function printResult(result: CommandResult) {
        for (const line of result.lines) {
          const color = ANSI[line.tone ?? "default"];
          term.writeln(`${color}${line.bold ? BOLD : ""}${line.text}${RESET}`);
        }
        if (result.explanation) {
          term.writeln(`${DIM}↳ ${result.explanation}${RESET}`);
        }
        if (result.exitCode !== 0) {
          term.writeln(`${ANSI.error}exit ${result.exitCode}${RESET}`);
        }
        term.writeln("");
      }

      function submit() {
        const input = bufferRef.current;
        bufferRef.current = "";
        cursorRef.current = 0;
        term.write("\r\n");
        if (!input.trim()) {
          writePrompt(term);
          return;
        }
        historyRef.current = [...historyRef.current.filter((item) => item !== input), input].slice(-120);
        historyIndexRef.current = -1;
        if (input.trim() === "clear" || input.trim() === "git clear") {
          term.clear();
          writePrompt(term);
          return;
        }
        const result = onCommandRef.current(input);
        if (result.interactive && onInteractiveRef.current) {
          onInteractiveRef.current(result.interactive);
        }
        printResult(result);
        if (result.meta?.openPage) {
          window.dispatchEvent(
            new CustomEvent("gitverse:navigate", { detail: { page: result.meta.openPage as string } }),
          );
        }
        writePrompt(term);
      }

      function complete() {
        const buffer = bufferRef.current;
        const pieces = buffer.split(/\s+/);
        const current = pieces[pieces.length - 1] ?? "";
        const isFirst = pieces.length === 1 || (pieces.length === 2 && pieces[0] === "git");
        const pool = isFirst
          ? [...GIT_SUBCOMMANDS, ...SHELL_COMMANDS]
          : [...completionsRef.current, ...SHELL_COMMANDS];
        const matches = Array.from(new Set(pool.filter((item) => item.startsWith(current)))).sort();
        if (matches.length === 0) return;
        const completion = matches.length === 1 ? matches[0] : commonPrefix(matches);
        if (!completion) {
          term.writeln("");
          term.writeln(matches.join("  "));
          redrawInput();
          return;
        }
        const next = [...pieces.slice(0, -1), completion].join(" ");
        bufferRef.current = pieces.length > 1 && !isFirst ? next : `${next} `;
        cursorRef.current = bufferRef.current.length;
        redrawInput();
      }

      function onData(data: string) {
        if (data === "\r") {
          submit();
          return;
        }
        if (data === "\u007f") {
          if (cursorRef.current === 0) return;
          bufferRef.current =
            bufferRef.current.slice(0, cursorRef.current - 1) + bufferRef.current.slice(cursorRef.current);
          cursorRef.current -= 1;
          redrawInput();
          return;
        }
        if (data === "\u0003") {
          term.write("^C\r\n");
          bufferRef.current = "";
          cursorRef.current = 0;
          writePrompt(term);
          return;
        }
        if (data === "\u000c") {
          term.clear();
          writePrompt(term);
          term.write(bufferRef.current);
          return;
        }
        if (data === "\u0001") {
          cursorRef.current = 0;
          redrawInput();
          return;
        }
        if (data === "\u0005") {
          cursorRef.current = bufferRef.current.length;
          redrawInput();
          return;
        }
        if (data === "\t") {
          complete();
          return;
        }
        if (data === "\u001b[A") {
          const items = historyRef.current;
          if (items.length === 0) return;
          historyIndexRef.current =
            historyIndexRef.current <= 0 ? items.length - 1 : historyIndexRef.current - 1;
          bufferRef.current = items[historyIndexRef.current] ?? "";
          cursorRef.current = bufferRef.current.length;
          redrawInput();
          return;
        }
        if (data === "\u001b[B") {
          const items = historyRef.current;
          if (items.length === 0) return;
          historyIndexRef.current =
            historyIndexRef.current >= items.length - 1 ? 0 : historyIndexRef.current + 1;
          bufferRef.current = items[historyIndexRef.current] ?? "";
          cursorRef.current = bufferRef.current.length;
          redrawInput();
          return;
        }
        if (data === "\u001b[D") {
          if (cursorRef.current > 0) {
            cursorRef.current -= 1;
            term.write("\x1b[D");
          }
          return;
        }
        if (data === "\u001b[C") {
          if (cursorRef.current < bufferRef.current.length) {
            cursorRef.current += 1;
            term.write("\x1b[C");
          }
          return;
        }
        if (data.startsWith("\u001b")) return;
        if (data === "\u0008") return;

        const printable = data.replace(/[\u0000-\u001f]/g, "");
        if (!printable) return;
        bufferRef.current =
          bufferRef.current.slice(0, cursorRef.current) + printable + bufferRef.current.slice(cursorRef.current);
        cursorRef.current += printable.length;
        // Simple append is safe because the cursor is usually at the end.
        if (cursorRef.current === bufferRef.current.length) {
          term.write(printable);
        } else {
          redrawInput();
        }
      }

      disposables = [term.onData(onData)];

      const resize = () => {
        try {
          fit.fit();
        } catch {
          // container may have zero size while hidden
        }
      };
      const observer = new ResizeObserver(resize);
      observer.observe(containerRef.current);
      window.addEventListener("resize", resize);
      disposables.push({
        dispose: () => {
          observer.disconnect();
          window.removeEventListener("resize", resize);
        },
      });
    })();

    return () => {
      disposed = true;
      initializedRef.current = false;
      disposables.forEach((disposable) => disposable.dispose());
      termRef.current?.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
    // The terminal is intentionally created once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socketKey]);

  return (
    <div
      ref={containerRef}
      className={className}
      role="application"
      aria-label="Git terminal"
      onClick={() => termRef.current?.focus()}
    />
  );
}

function commonPrefix(values: string[]): string {
  if (values.length === 0) return "";
  let prefix = values[0];
  for (const value of values.slice(1)) {
    let index = 0;
    while (index < prefix.length && index < value.length && prefix[index] === value[index]) index += 1;
    prefix = prefix.slice(0, index);
  }
  return prefix;
}
