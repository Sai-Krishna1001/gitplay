"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Cloud,
  Code2,
  FileDiff,
  GitBranch,
  GitCommitHorizontal,
  GitGraph,
  GripHorizontal,
  Info,
  LayoutPanelLeft,
  Plus,
  Redo2,
  RotateCcw,
  TerminalSquare,
  Undo2,
  X,
} from "lucide-react";
import { cn, relativeTime } from "@/lib/utils";
import { useSimulation } from "@/lib/store/simulation-store";
import {
  describeHead,
  workingFiles,
} from "@/lib/git-engine/engine";
import { diffFileMaps, renderUnifiedDiff } from "@/lib/git-engine/diff";
import {
  getStatus,
  headFiles,
  upstreamStatus,
} from "@/lib/git-engine/repository";
import { shortHash } from "@/lib/git-engine/hash";
import type { GitRepository, InteractivePrompt, InteractiveRebaseItem } from "@/lib/git-engine/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Terminal } from "@/components/workspace/terminal";
import { CodeEditor } from "@/components/workspace/code-editor";
import { FileExplorer } from "@/components/workspace/file-explorer";
import { BranchList } from "@/components/workspace/branches-panel";
import { StatusPanel, OperationBanner } from "@/components/workspace/repo-status";
import { InternalsPanel } from "@/components/workspace/internals-panel";
import { CommitGraph } from "@/components/workspace/commit-graph";

type CenterTab = "editor" | "graph";
type BottomPanelTab = "terminal" | "diff" | "internals";
type RightTab = "status" | "branches" | "remote";

function DiffView({
  repo,
  selectedPath,
  onOpenFile,
}: {
  repo: GitRepository;
  selectedPath: string | null;
  onOpenFile: (path: string) => void;
}) {
  const [scope, setScope] = useState<"unstaged" | "staged">("unstaged");
  const diffs = useMemo(() => {
    const base = scope === "staged" ? headFiles(repo) : repo.index;
    const target = scope === "staged" ? repo.index : repo.workingTree;
    const all = diffFileMaps(base, target);
    return selectedPath ? all.filter((diff) => diff.path === selectedPath) : all;
  }, [repo, scope, selectedPath]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-inset/40">
      <div className="flex h-8 shrink-0 items-center gap-1 border-b border-line px-2">
        {(["unstaged", "staged"] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setScope(option)}
            className={cn(
              "rounded-md px-2 py-1 font-mono text-[10px] capitalize transition-colors",
              scope === option ? "bg-surface-2 text-ink" : "text-ink-3 hover:text-ink-2",
            )}
          >
            {option}
          </button>
        ))}
        <span className="ml-auto font-mono text-[9px] text-ink-3">
          {diffs.length} file{diffs.length === 1 ? "" : "s"}
          {selectedPath ? ` · ${selectedPath}` : ""}
        </span>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        {diffs.length === 0 ? (
          <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-2 px-4 text-center">
            <CircleDot className="size-5 text-ink-3/50" />
            <p className="text-[11px] text-ink-3">
              {scope === "staged" ? "Nothing staged yet." : "No unstaged changes."}
            </p>
          </div>
        ) : (
          <div className="p-2">
            {diffs.map((diff) => (
              <div key={diff.path} className="mb-2 overflow-hidden rounded-lg border border-line">
                <button
                  type="button"
                  onClick={() => onOpenFile(diff.path)}
                  className="flex w-full items-center gap-2 border-b border-line bg-surface-2/70 px-2.5 py-1.5 text-left"
                >
                  <FileDiff className="size-3.5 text-ink-3" />
                  <span className="truncate font-mono text-[10.5px] text-ink-2">{diff.path}</span>
                  <span className="ml-auto font-mono text-[9px] text-accent">+{diff.additions}</span>
                  <span className="font-mono text-[9px] text-red">-{diff.deletions}</span>
                </button>
                <pre className="overflow-x-auto bg-base/70 p-2 font-mono text-[10px] leading-[1.6]">
                  {renderUnifiedDiff(diff).map((line, index) => (
                    <div
                      key={`${diff.path}-${index}`}
                      className={cn(
                        "min-w-max px-1",
                        line.startsWith("+") && !line.startsWith("+++")
                          ? "bg-accent/[0.07] text-accent/90"
                          : line.startsWith("-") && !line.startsWith("---")
                            ? "bg-red/[0.07] text-red/90"
                            : line.startsWith("@@")
                              ? "text-violet/80"
                              : "text-ink-3",
                      )}
                    >
                      {line || " "}
                    </div>
                  ))}
                </pre>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

export function Playground() {
  const sim = useSimulation((state) => state.sim);
  const selectedPath = useSimulation((state) => state.selectedPath);
  const selectedCommit = useSimulation((state) => state.selectedCommit);
  const openFiles = useSimulation((state) => state.openFiles);
  const bottomTab = useSimulation((state) => state.bottomTab);
  const terminalHeight = useSimulation((state) => state.terminalHeight);
  const history = useSimulation((state) => state.history);
  const undoStack = useSimulation((state) => state.undoStack);
  const redoStack = useSimulation((state) => state.redoStack);
  const run = useSimulation((state) => state.run);
  const undo = useSimulation((state) => state.undo);
  const redo = useSimulation((state) => state.redo);
  const selectFile = useSimulation((state) => state.selectFile);
  const selectCommit = useSimulation((state) => state.selectCommit);
  const openFile = useSimulation((state) => state.openFile);
  const closeFile = useSimulation((state) => state.closeFile);
  const writeFile = useSimulation((state) => state.writeFile);
  const deleteFile = useSimulation((state) => state.deleteFile);
  const setTerminalHeight = useSimulation((state) => state.setTerminalHeight);
  const setBottomTab = useSimulation((state) => state.setBottomTab);
  const applyInteractivePlan = useSimulation((state) => state.applyInteractivePlan);

  const [centerTab, setCenterTab] = useState<CenterTab>("editor");
  const [rightTab, setRightTab] = useState<RightTab>("status");
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFilePath, setNewFilePath] = useState("");
  const [mobilePanel, setMobilePanel] = useState<"status" | "branches" | null>(null);
  const [interactive, setInteractive] = useState<InteractivePrompt | null>(null);
  const [planItems, setPlanItems] = useState<InteractiveRebaseItem[]>([]);
  const dragRef = useRef<{ startY: number; startHeight: number } | null>(null);

  const developer = sim.developers.find((item) => item.id === sim.activeDeveloperId) ?? sim.developers[0];
  const repo = developer?.repo;
  const status = useMemo(() => (repo ? getStatus(repo) : null), [repo]);
  const files = useMemo(() => (repo ? workingFiles(repo) : []), [repo]);
  const aheadBehind = useMemo(() => (repo ? upstreamStatus(repo) : { ahead: 0, behind: 0 }), [repo]);
  const trackedFile = repo && selectedPath ? repo.workingTree[selectedPath] : undefined;
  const selectedCommitData = repo && selectedCommit ? repo.commits[selectedCommit] : null;
  const committedPaths = repo ? openFiles.filter((path) => path in repo.workingTree) : [];

  const runCommand = useCallback(
    (command: string) => {
      const trimmed = command.trim();
      if (!trimmed) return run("");
      return run(trimmed);
    },
    [run],
  );

  const command = useCallback(
    (input: string) => {
      const result = runCommand(input);
      if (result.meta?.openPage === "graph") setCenterTab("graph");
      return result;
    },
    [runCommand],
  );

  useEffect(() => {
    function onNavigate(event: Event) {
      const detail = (event as CustomEvent<{ page: string }>).detail;
      if (detail?.page === "graph") setCenterTab("graph");
      if (detail?.page === "status") setRightTab("status");
      if (detail?.page === "branches") setRightTab("branches");
      if (detail?.page === "remote") setRightTab("remote");
    }
    window.addEventListener("gitverse:navigate", onNavigate);
    return () => window.removeEventListener("gitverse:navigate", onNavigate);
  }, []);

  useEffect(() => {
    function onMove(event: PointerEvent) {
      if (!dragRef.current) return;
      const delta = event.clientY - dragRef.current.startY;
      setTerminalHeight(dragRef.current.startHeight - delta);
    }
    function onUp() {
      dragRef.current = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [setTerminalHeight]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const meta = event.metaKey || event.ctrlKey;
      if (meta && event.key.toLowerCase() === "z" && !event.shiftKey) {
        if (document.activeElement?.closest(".monaco-editor")) return;
        event.preventDefault();
        undo();
      }
      if (meta && (event.key.toLowerCase() === "y" || (event.key.toLowerCase() === "z" && event.shiftKey))) {
        event.preventDefault();
        redo();
      }
      if (meta && event.key.toLowerCase() === "j") {
        event.preventDefault();
        setBottomTab("terminal");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [redo, setBottomTab, undo]);

  useEffect(() => {
    if (!repo || !selectedPath || !(selectedPath in repo.workingTree)) return;
    if (!openFiles.includes(selectedPath)) openFile(selectedPath);
  }, [openFiles, openFile, repo?.workingTree, selectedPath]);

  function createFile() {
    const path = newFilePath.trim().replace(/^\/+/, "");
    if (!path) return;
    writeFile(path, "");
    setNewFileOpen(false);
    setNewFilePath("");
    setCenterTab("editor");
    setBottomTab("terminal");
  }

  function handleInteractive(prompt: InteractivePrompt) {
    setInteractive(prompt);
    setPlanItems(prompt.items);
  }

  function confirmPlan() {
    if (!interactive) return;
    const result = applyInteractivePlan(interactive.upstreamRef, planItems);
    setInteractive(null);
    setBottomTab("terminal");
    if (result.interactive) setInteractive(result.interactive);
  }

  function movePlan(index: number, direction: -1 | 1) {
    setPlanItems((items) => {
      const next = [...items];
      const target = index + direction;
      if (target < 0 || target >= next.length) return items;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function cycleAction(index: number) {
    setPlanItems((items) => {
      const next = [...items];
      const actions: InteractiveRebaseItem["action"][] = ["pick", "squash", "drop"];
      const current = actions.indexOf(next[index].action);
      next[index] = { ...next[index], action: actions[(current + 1) % actions.length] };
      return next;
    });
  }

  const completions = useMemo(
    () => {
      if (!repo) return [];
      return [
        ...Object.keys(repo.branches),
        ...Object.keys(repo.tags),
        ...files.map((file) => file.path),
        ...Object.keys(repo.remotes),
        ...Object.keys(repo.remoteRefs),
        "origin/main",
      ].filter(Boolean) as string[];
    },
    [files, repo],
  );

  if (!developer || !repo || !status) {
    return (
      <div className="flex h-[calc(100dvh-54px)] min-h-[520px] items-center justify-center bg-base text-ink-3">
        No developer workspace is available.
      </div>
    );
  }

  const promptName = `${developer.name.split(" ")[0]?.toLowerCase() ?? "dev"}@gitverse`;
  const promptPath = `${sim.projectName}${repo.head.type === "branch" ? ` (${repo.head.branch})` : " (detached)"}`;

  const contextPanel = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-8 shrink-0 items-center gap-0.5 border-b border-line px-1.5">
        {(
          [
            { id: "status", label: "Status" },
            { id: "branches", label: "Branches" },
            { id: "remote", label: "Remote" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setRightTab(tab.id)}
            className={cn(
              "relative rounded-md px-2 py-1 text-[10.5px] transition-colors",
              rightTab === tab.id ? "text-ink" : "text-ink-3 hover:text-ink-2",
            )}
          >
            {tab.label}
            {rightTab === tab.id && <span className="absolute inset-x-1.5 -bottom-[5px] h-px bg-accent" />}
          </button>
        ))}
        <span className="ml-auto flex items-center gap-1 font-mono text-[9px] text-ink-3">
          <span className={cn("size-1.5 rounded-full", status.clean ? "bg-accent/70" : "bg-amber/80")} />
          {status.clean ? "clean" : `${status.staged.length + status.unstaged.length + status.untracked.length}`}
        </span>
      </div>
      <div className="min-h-0 flex-1">
        {rightTab === "status" && (
          <StatusPanel repo={repo} onCommand={command} onOpenFile={(path) => { openFile(path); setCenterTab("editor"); }} />
        )}
        {rightTab === "branches" && <BranchList repo={repo} onCommand={command} />}
        {rightTab === "remote" && (
          <ScrollArea className="h-full">
            <div className="space-y-3 p-3">
              <div className="rounded-lg border border-line bg-surface-2/50 p-2.5">
                <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-3">
                  <Cloud className="size-3" /> origin
                </p>
                <p className="mt-1 break-all font-mono text-[10px] text-ink-2">{sim.remote.url}</p>
                <p className="mt-1 font-mono text-[9px] text-ink-3">
                  {status.upstream ? `upstream ${status.upstream}` : "no upstream configured"}
                </p>
                <div className="mt-2 flex gap-1">
                  <Button variant="secondary" size="sm" className="h-7 flex-1 text-[10px]" onClick={() => command("git fetch origin")}>
                    <ArrowDownToLine className="size-3" /> Fetch
                  </Button>
                  <Button variant="secondary" size="sm" className="h-7 flex-1 text-[10px]" onClick={() => command("git pull")}>
                    <ArrowDownToLine className="size-3" /> Pull
                  </Button>
                  <Button size="sm" className="h-7 flex-1 text-[10px]" onClick={() => command("git push")}>
                    <ArrowUpFromLine className="size-3" /> Push
                  </Button>
                </div>
                {(aheadBehind.ahead > 0 || aheadBehind.behind > 0) && (
                  <p className="mt-1.5 font-mono text-[9px] text-ink-3">
                    ahead {aheadBehind.ahead} · behind {aheadBehind.behind}
                  </p>
                )}
              </div>
              <div>
                <p className="mb-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-3">Remote-tracking refs</p>
                {Object.entries(repo.remoteRefs).length === 0 && (
                  <p className="px-1 py-1 text-[10px] text-ink-3">Fetch to populate origin/*.</p>
                )}
                {Object.entries(repo.remoteRefs).map(([name, hash]) => (
                  <div key={name} className="flex items-center justify-between rounded px-1.5 py-0.5 font-mono text-[10px] hover:bg-surface-2">
                    <span className="truncate text-blue/80">{name}</span>
                    <span className="text-ink-3">{shortHash(hash)}</span>
                  </div>
                ))}
              </div>
              <Separator />
              <div>
                <p className="mb-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-3">Pull requests</p>
                {sim.pullRequests.map((pr) => (
                  <div key={pr.id} className="rounded-md border border-line bg-inset/60 p-2">
                    <div className="flex items-center gap-1.5">
                      <GitBranch className="size-3 text-ink-3" />
                      <span className="truncate text-[10.5px] text-ink-2">
                        #{pr.number} {pr.title}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[9px] text-ink-3">
                      {pr.sourceBranch} → {pr.targetBranch} · {pr.status}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </ScrollArea>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-[calc(100dvh-54px)] min-h-[520px] flex-col overflow-hidden bg-base">
      <OperationBanner repo={repo} onCommand={command} />

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[206px] shrink-0 flex-col border-r border-line bg-surface/40 md:flex">
          <div className="min-h-0 flex-1">
            <FileExplorer
              files={files}
              selectedPath={selectedPath}
              onSelectFile={(path) => {
                openFile(path);
                setCenterTab("editor");
              }}
              onCreate={() => setNewFileOpen(true)}
              onDeleteFile={deleteFile}
            />
          </div>
          <div className="h-[190px] shrink-0 border-t border-line">
            <BranchList repo={repo} onCommand={command} />
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line bg-surface/30 px-2">
            <div className="flex items-center gap-0.5 rounded-lg border border-line bg-inset/60 p-0.5">
              {(
                [
                  { id: "editor", label: "Editor", icon: Code2 },
                  { id: "graph", label: "Commit graph", icon: GitGraph },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCenterTab(tab.id)}
                    className={cn(
                      "flex h-6 items-center gap-1.5 rounded-md px-2 text-[10.5px] transition-colors",
                      centerTab === tab.id ? "bg-elevated text-ink" : "text-ink-3 hover:text-ink-2",
                    )}
                  >
                    <Icon className="size-3" /> {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="hidden min-w-0 items-center gap-1.5 lg:flex">
              <Badge variant={status.clean ? "accent" : "amber"}>{describeHead(repo)}</Badge>
              {aheadBehind.ahead > 0 && <Badge variant="ghost">↑{aheadBehind.ahead}</Badge>}
              {aheadBehind.behind > 0 && <Badge variant="blue">↓{aheadBehind.behind}</Badge>}
            </div>

            <div className="ml-auto flex items-center gap-1">
              {committedPaths.slice(-4).map((path) => (
                <button
                  key={path}
                  type="button"
                  onClick={() => {
                    selectFile(path);
                    setCenterTab("editor");
                  }}
                  className={cn(
                    "hidden max-w-[120px] items-center gap-1 rounded-md border px-1.5 py-1 font-mono text-[9.5px] transition-colors xl:flex",
                    selectedPath === path
                      ? "border-accent/30 bg-accent/[0.07] text-accent"
                      : "border-line bg-inset/50 text-ink-3 hover:text-ink-2",
                  )}
                >
                  <span className="truncate">{path.split("/").pop()}</span>
                </button>
              ))}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="size-7" onClick={() => undo()} disabled={undoStack.length === 0} aria-label="Undo">
                    <Undo2 className="size-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Undo last command</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="size-7" onClick={() => redo()} disabled={redoStack.length === 0} aria-label="Redo">
                    <Redo2 className="size-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Redo</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="size-7" onClick={() => command("git fetch origin")} aria-label="Fetch">
                    <RotateCcw className="size-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Fetch origin</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="secondary" size="sm" className="h-7 gap-1 px-2 text-[10px] md:hidden" onClick={() => setMobilePanel("status")}>
                    <LayoutPanelLeft className="size-3" /> Panels
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Open panels</TooltipContent>
              </Tooltip>
            </div>
          </div>

          <div className="relative min-h-0 flex-1">
            <div className={cn("absolute inset-0", centerTab === "editor" ? "block" : "hidden")}>
              <CodeEditor
                path={selectedPath}
                content={trackedFile ?? ""}
                onChange={(value) => selectedPath && writeFile(selectedPath, value)}
                onSave={(value) => selectedPath && writeFile(selectedPath, value)}
                onClose={() => selectedPath && closeFile(selectedPath)}
                onCreate={() => setNewFileOpen(true)}
              />
            </div>
            <div className={cn("absolute inset-0", centerTab === "graph" ? "block" : "hidden")}>
              <CommitGraph repo={repo} selectedCommit={selectedCommit} onSelectCommit={selectCommit} />
              {selectedCommitData && (
                <div className="pointer-events-none absolute inset-x-2 bottom-2 z-10 flex justify-center sm:inset-x-auto sm:left-3 sm:justify-start">
                  <div className="pointer-events-auto w-full max-w-[420px] rounded-xl border border-line-strong bg-surface/95 p-3 shadow-2xl backdrop-blur">
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent/12 text-accent">
                        <GitCommitHorizontal className="size-3" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11.5px] font-medium text-ink">{selectedCommitData.message.split("\n")[0]}</p>
                        <p className="mt-0.5 font-mono text-[9px] text-ink-3">
                          {shortHash(selectedCommitData.hash)} · {selectedCommitData.author.name} ·{" "}
                          {relativeTime(selectedCommitData.timestamp)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectCommit(null)}
                        className="rounded p-0.5 text-ink-3 hover:bg-elevated hover:text-ink"
                        aria-label="Close commit details"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      <Badge variant="ghost">{selectedCommitData.parents.length} parent{selectedCommitData.parents.length === 1 ? "" : "s"}</Badge>
                      <Badge variant="ghost">{Object.keys(selectedCommitData.files).length} files</Badge>
                      {selectedCommitData.parents[0] && (
                        <Badge variant="violet">
                          {diffFileMaps(repo.commits[selectedCommitData.parents[0]]?.files ?? {}, selectedCommitData.files).length} changed
                        </Badge>
                      )}
                    </div>
                    <div className="mt-2 flex gap-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="h-6 text-[10px]"
                        onClick={() => {
                          command(`git show ${shortHash(selectedCommitData.hash)} --stat`);
                          setBottomTab("terminal");
                        }}
                      >
                        Show in terminal
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize bottom panel"
            tabIndex={0}
            onPointerDown={(event) => {
              dragRef.current = { startY: event.clientY, startHeight: terminalHeight };
              document.body.style.cursor = "row-resize";
              document.body.style.userSelect = "none";
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowUp") setTerminalHeight(terminalHeight + 24);
              if (event.key === "ArrowDown") setTerminalHeight(terminalHeight - 24);
            }}
            className="group flex h-2 shrink-0 cursor-row-resize items-center justify-center border-y border-line bg-surface/50 hover:bg-elevated"
          >
            <GripHorizontal className="size-3 text-ink-3/50 group-hover:text-ink-3" />
          </div>

          <div style={{ height: terminalHeight }} className="flex shrink-0 flex-col bg-base">
            <div className="flex h-8 shrink-0 items-center gap-0.5 border-b border-line px-2">
              {(
                [
                  { id: "terminal", label: "Terminal", icon: TerminalSquare },
                  { id: "diff", label: "Diff", icon: FileDiff },
                  { id: "internals", label: "Internals", icon: Info },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setBottomTab(tab.id)}
                    className={cn(
                      "flex h-6 items-center gap-1.5 rounded-md px-2 text-[10.5px] transition-colors",
                      bottomTab === tab.id ? "bg-surface-2 text-ink" : "text-ink-3 hover:text-ink-2",
                    )}
                  >
                    <Icon className="size-3" /> {tab.label}
                    {tab.id === "diff" && (status.staged.length > 0 || status.unstaged.length > 0) && (
                      <span className="ml-0.5 size-1.5 rounded-full bg-amber" />
                    )}
                  </button>
                );
              })}
              <div className="ml-auto flex items-center gap-2 font-mono text-[9px] text-ink-3">
                <span className="hidden sm:inline">⌘J</span>
                <span className="flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-accent/70" /> {shortHash(repo.head.type === "branch" ? repo.branches[repo.head.branch]?.commit ?? "" : repo.head.commit) || "unborn"}
                </span>
              </div>
            </div>
            <div className="relative min-h-0 flex-1">
              <div className={cn("absolute inset-0", bottomTab === "terminal" ? "block" : "hidden")}>
                <Terminal
                  prompt={promptName}
                  path={promptPath}
                  history={history}
                  completions={completions}
                  socketKey={`${sim.id}-${developer.id}`}
                  onCommand={command}
                  onInteractive={handleInteractive}
                  className="h-full w-full"
                />
              </div>
              <div className={cn("absolute inset-0", bottomTab === "diff" ? "block" : "hidden")}>
                <DiffView repo={repo} selectedPath={selectedPath} onOpenFile={(path) => { openFile(path); setCenterTab("editor"); }} />
              </div>
              <div className={cn("absolute inset-0", bottomTab === "internals" ? "block" : "hidden")}>
                <InternalsPanel repo={repo} />
              </div>
            </div>
          </div>
        </section>

        <aside className="hidden w-[292px] shrink-0 border-l border-line bg-surface/40 lg:flex lg:flex-col">{contextPanel}</aside>
      </div>

      <Dialog open={newFileOpen} onOpenChange={setNewFileOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Create a working tree file</DialogTitle>
            <DialogDescription>
              The file is created untracked. Stage it with <span className="font-mono text-ink-2">git add</span> when ready.
            </DialogDescription>
          </DialogHeader>
          <div className="p-5">
            <Input
              autoFocus
              value={newFilePath}
              onChange={(event) => setNewFilePath(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") createFile();
              }}
              placeholder="src/components/task-list.tsx"
              className="font-mono text-[12px]"
              aria-label="New file path"
            />
            {files.some((file) => file.path === newFilePath.trim()) && (
              <p className="mt-2 text-[10.5px] text-amber">That file already exists and will be opened.</p>
            )}
            {newFilePath.trim().split("/").some((part) => part === "..") && (
              <p className="mt-2 flex items-center gap-1 text-[10.5px] text-red">
                <AlertTriangle className="size-3" /> Path cannot traverse outside the repository.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setNewFileOpen(false)}>
              Cancel
            </Button>
            <Button onClick={createFile} disabled={!newFilePath.trim()}>
              <Plus /> Create file
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(interactive)} onOpenChange={(open) => !open && setInteractive(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Interactive rebase plan</DialogTitle>
            <DialogDescription>
              Reorder commits, then set each action. <span className="font-mono text-ink-2">squash</span> folds a
              commit into the one above it; <span className="font-mono text-ink-2">drop</span> removes it.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[380px] overflow-y-auto p-3">
            <div className="mb-1 grid grid-cols-[auto_1fr_auto] items-center gap-2 px-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-3">
              <span>Action</span>
              <span>Commit</span>
              <span>Order</span>
            </div>
            {planItems.map((item, index) => (
              <div
                key={`${item.hash}-${index}`}
                className="grid grid-cols-[auto_1fr_auto] items-center gap-2 rounded-lg border border-line bg-surface-2/50 px-2 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => cycleAction(index)}
                  className={cn(
                    "w-[62px] rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] uppercase transition-colors",
                    item.action === "pick"
                      ? "border-accent/30 bg-accent/10 text-accent"
                      : item.action === "squash"
                        ? "border-violet/30 bg-violet/10 text-violet"
                        : "border-red/30 bg-red/10 text-red",
                  )}
                  title="Cycle action"
                >
                  {item.action}
                </button>
                <div className="min-w-0">
                  <p className="truncate text-[11px] text-ink-2">{item.message}</p>
                  <p className="font-mono text-[9px] text-ink-3">{shortHash(item.hash)}</p>
                </div>
                <div className="flex items-center gap-0.5">
                  <Button variant="ghost" size="icon" className="size-5" onClick={() => movePlan(index, -1)} disabled={index === 0} aria-label="Move up">
                    <ChevronUp className="size-3" />
                  </Button>
                  <Button variant="ghost" size="icon" className="size-5" onClick={() => movePlan(index, 1)} disabled={index === planItems.length - 1} aria-label="Move down">
                    <ChevronDown className="size-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setInteractive(null)}>
              Cancel
            </Button>
            <Button onClick={confirmPlan} disabled={planItems.every((item) => item.action === "drop")}>
              <GitCommitHorizontal /> Replay plan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Sheet open={mobilePanel !== null} onOpenChange={(open) => !open && setMobilePanel(null)}>
        <SheetContent side="right" className="w-[92vw] max-w-[360px] p-0">
          <SheetTitle className="sr-only">Repository panels</SheetTitle>
          <div className="flex items-center gap-1 border-b border-line p-2 pt-3">
            {(["status", "branches"] as const).map((tab) => (
              <Button
                key={tab}
                variant={mobilePanel === tab ? "secondary" : "ghost"}
                size="sm"
                className="h-7 flex-1 text-[10.5px] capitalize"
                onClick={() => setMobilePanel(tab)}
              >
                {tab}
              </Button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            {mobilePanel === "status" && <StatusPanel repo={repo} onCommand={command} onOpenFile={(path) => { openFile(path); setCenterTab("editor"); setMobilePanel(null); }} />}
            {mobilePanel === "branches" && <BranchList repo={repo} onCommand={command} />}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
