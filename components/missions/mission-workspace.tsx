"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  CircleDot,
  Clock3,
  Code2,
  Copy,
  FileCode2,
  GitBranch,
  GitCommitHorizontal,
  GitGraph,
  Lightbulb,
  ListChecks,
  Play,
  RotateCcw,
  ShieldCheck,
  Target,
  TerminalSquare,
  Trophy,
  X,
} from "lucide-react";
import { runCommand, describeHead, workingFiles } from "@/lib/git-engine/engine";
import { getStatus } from "@/lib/git-engine/repository";
import { shortHash } from "@/lib/git-engine/hash";
import {
  createMissionSimulation,
  evaluateMission,
  MISSION_DEVELOPER,
  repoFor,
  type Mission,
} from "@/lib/content/missions";
import { getScenario } from "@/lib/content/scenarios";
import { getChallenge } from "@/lib/content/challenges";
import type {
  CommandResult,
  InteractivePrompt,
  InteractiveRebaseItem,
  Simulation,
  ValidationResult,
} from "@/lib/git-engine/types";
import { useLearning } from "@/lib/store/learning-store";
import { cn, pct } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Terminal } from "@/components/workspace/terminal";
import { CodeEditor } from "@/components/workspace/code-editor";
import { FileExplorer } from "@/components/workspace/file-explorer";
import { CommitGraph } from "@/components/workspace/commit-graph";
import { OperationBanner } from "@/components/workspace/repo-status";

type MissionKind = "scenario" | "challenge";
type CenterTab = "editor" | "graph";

const DIFFICULTY_STYLES: Record<Mission["difficulty"], string> = {
  Starter: "border-accent/25 bg-accent/10 text-accent",
  Intermediate: "border-blue/25 bg-blue/10 text-blue",
  Advanced: "border-violet/25 bg-violet/10 text-violet",
  Expert: "border-amber/25 bg-amber/10 text-amber",
};

function executableSolutionCommand(command: string): boolean {
  const trimmed = command.trim();
  return /^(git|echo|touch|ls|cat|pwd)\b/.test(trimmed);
}

function missionFor(kind: MissionKind, slug: string): Mission | undefined {
  return kind === "scenario" ? getScenario(slug) : getChallenge(slug);
}

export function MissionWorkspace({ kind, slug }: { kind: MissionKind; slug: string }) {
  const mission = missionFor(kind, slug);
  if (!mission) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center">
        <p className="text-[14px] font-medium text-ink">Mission unavailable</p>
        <p className="mt-1 text-[12px] text-ink-3">The requested {kind} could not be loaded.</p>
        <Button className="mt-4" asChild>
          <Link href={kind === "scenario" ? "/scenarios" : "/challenges"}>Back to arena</Link>
        </Button>
      </div>
    );
  }
  return <MissionRunner mission={mission} kind={kind} />;
}

function MissionRunner({ mission, kind }: { mission: Mission; kind: MissionKind }) {
  const [sim, setSim] = useState<Simulation>(() => createMissionSimulation(mission));
  const simRef = useRef(sim);
  const historyRef = useRef<string[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [commandCount, setCommandCount] = useState(0);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [selectedCommit, setSelectedCommit] = useState<string | null>(null);
  const [centerTab, setCenterTab] = useState<CenterTab>("editor");
  const [evaluation, setEvaluation] = useState<ValidationResult | null>(null);
  const [hintsShown, setHintsShown] = useState(0);
  const [interactive, setInteractive] = useState<InteractivePrompt | null>(null);
  const [planItems, setPlanItems] = useState<InteractiveRebaseItem[]>([]);
  const [solutionOpen, setSolutionOpen] = useState(false);
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFilePath, setNewFilePath] = useState("");
  const [notice, setNotice] = useState<{ tone: "accent" | "warning" | "error"; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const completedScenarios = useLearning((state) => state.completedScenarios);
  const solvedChallenges = useLearning((state) => state.solvedChallenges);
  const completeScenario = useLearning((state) => state.completeScenario);
  const solveChallenge = useLearning((state) => state.solveChallenge);

  const complete = kind === "scenario" ? completedScenarios.includes(mission.id) : solvedChallenges.includes(mission.id);
  const repo = repoFor(sim);
  const files = useMemo(() => workingFiles(repo), [repo]);
  const status = useMemo(() => getStatus(repo), [repo]);
  const selectedContent = selectedPath ? repo.workingTree[selectedPath] ?? "" : "";
  const passedChecks = evaluation?.checks.filter((check) => check.passed).length ?? 0;
  const checkProgress = pct(passedChecks, mission.checks.length);

  const completions = useMemo(
    () => [
      ...Object.keys(repo.branches),
      ...Object.keys(repo.tags),
      ...files.map((file) => file.path),
      ...Object.keys(repo.remotes),
      ...Object.keys(repo.remoteRefs),
      "origin/main",
    ].filter(Boolean) as string[],
    [files, repo.branches, repo.remotes, repo.remoteRefs, repo.tags],
  );

  function publish(next: Simulation) {
    simRef.current = next;
    setSim(next);
  }

  function execute(input: string): CommandResult {
    const next = structuredClone(simRef.current);
    const trimmed = input.trim();
    const result = runCommand(next, input, {
      history: historyRef.current,
      developerId: MISSION_DEVELOPER,
      now: Date.now(),
    });
    if (trimmed) {
      historyRef.current = [...historyRef.current, trimmed].slice(-120);
      setHistory(historyRef.current);
      setCommandCount((count) => count + 1);
    }
    publish(next);
    if (result.interactive) {
      setInteractive(result.interactive);
      setPlanItems(result.interactive.items);
    }
    return result;
  }

  function updateFile(value: string) {
    if (!selectedPath) return;
    if ((repo.workingTree[selectedPath] ?? "") === value) return;
    const next = structuredClone(simRef.current);
    const developer = next.developers.find((item) => item.id === MISSION_DEVELOPER);
    if (!developer) return;
    developer.repo.workingTree[selectedPath] = value;
    publish(next);
  }

  function selectFile(path: string) {
    setSelectedPath(path);
    setCenterTab("editor");
  }

  function createFile() {
    const path = newFilePath.trim().replace(/^\/+/, "");
    if (!path) return;
    const next = structuredClone(simRef.current);
    const developer = next.developers.find((item) => item.id === MISSION_DEVELOPER);
    if (!developer) return;
    if (!(path in developer.repo.workingTree)) developer.repo.workingTree[path] = "";
    publish(next);
    setSelectedPath(path);
    setCenterTab("editor");
    setNewFileOpen(false);
    setNewFilePath("");
  }

  function deleteFile(path: string) {
    const next = structuredClone(simRef.current);
    const developer = next.developers.find((item) => item.id === MISSION_DEVELOPER);
    if (!developer) return;
    delete developer.repo.workingTree[path];
    publish(next);
    if (selectedPath === path) setSelectedPath(null);
  }

  function resetMission() {
    const next = createMissionSimulation(mission);
    simRef.current = next;
    historyRef.current = [];
    setSim(next);
    setHistory([]);
    setCommandCount(0);
    setSelectedPath(null);
    setSelectedCommit(null);
    setEvaluation(null);
    setHintsShown(0);
    setInteractive(null);
    setPlanItems([]);
    setSolutionOpen(false);
    setNotice(null);
    setCenterTab("editor");
  }

  function runChecks() {
    const result = evaluateMission(mission.checks, simRef.current, repoFor(simRef.current));
    setEvaluation(result);
    if (result.passed) {
      if (kind === "scenario") completeScenario(mission.id);
      else solveChallenge(mission.id, commandCount);
      setNotice({
        tone: "accent",
        text: kind === "scenario" ? "Scenario resolved. Your progress has been saved." : "Challenge solved. Your progress has been saved.",
      });
    } else {
      setNotice({
        tone: "warning",
        text: `${result.checks.filter((check) => !check.passed).length} condition(s) still need attention.`,
      });
    }
  }

  function applyPlan() {
    if (!interactive) return;
    const next = structuredClone(simRef.current);
    const result = runCommand(next, `git rebase -i ${interactive.upstreamRef}`, {
      history: historyRef.current,
      developerId: MISSION_DEVELOPER,
      now: Date.now(),
      interactivePlan: planItems,
    });
    publish(next);
    setInteractive(null);
    if (result.interactive) {
      setInteractive(result.interactive);
      setPlanItems(result.interactive.items);
    }
    setNotice({
      tone: result.ok ? "accent" : "warning",
      text: result.ok
        ? "Rebase plan applied. Run the checks when you are ready."
        : result.lines.map((line) => line.text).join(" ").slice(0, 220) || "The rebase needs more work.",
    });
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

  function cyclePlanAction(index: number) {
    setPlanItems((items) => {
      const next = [...items];
      const actions: InteractiveRebaseItem["action"][] = ["pick", "squash", "drop"];
      const current = actions.indexOf(next[index].action);
      next[index] = { ...next[index], action: actions[(current + 1) % actions.length] };
      return next;
    });
  }

  function replaySolution() {
    const next = createMissionSimulation(mission);
    const commands: string[] = [];
    let openedPlanner = false;
    for (const step of mission.solution) {
      if (!executableSolutionCommand(step.command)) continue;
      const result = runCommand(next, step.command, {
        history: commands,
        developerId: MISSION_DEVELOPER,
        now: Date.now(),
      });
      commands.push(step.command);
      if (result.interactive) {
        setInteractive(result.interactive);
        setPlanItems(result.interactive.items);
        openedPlanner = true;
        break;
      }
    }
    simRef.current = next;
    historyRef.current = commands;
    setSim(next);
    setHistory(commands);
    setCommandCount(commands.length);
    setSelectedPath(null);
    setSelectedCommit(null);
    setEvaluation(null);
    setSolutionOpen(false);
    setCenterTab("editor");
    setNotice({
      tone: "warning",
      text: openedPlanner
        ? "Scripted steps applied. Finish the interactive rebase in the planner."
        : "Scripted steps applied. Manual editor steps in the solution still need to be completed.",
    });
  }

  async function copy(command: string) {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(command);
      window.setTimeout(() => setCopied(null), 1400);
    } catch {
      setCopied(null);
    }
  }

  const promptName = "maya@gitverse";
  const promptPath = `${sim.projectName}${repo.head.type === "branch" ? ` (${repo.head.branch})` : " (detached)"}`;
  const backHref = kind === "scenario" ? "/scenarios" : "/challenges";
  const heading = kind === "scenario" ? "Scenario" : "Challenge";

  return (
    <div className="mx-auto max-w-[1500px] px-3 py-4 sm:px-5">
      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[10.5px] text-ink-3">
        <Link href={backHref} className="flex items-center gap-1 hover:text-ink-2">
          <ArrowLeft className="size-3" /> {kind === "scenario" ? "Scenarios" : "Challenges"}
        </Link>
        <span className="text-ink-3/50">/</span>
        <span className="truncate text-ink-2">{mission.title}</span>
        <span className="ml-auto flex items-center gap-2">
          {complete && (
            <Badge variant="accent">
              <Trophy className="size-3" /> completed
            </Badge>
          )}
          <Badge variant="ghost">{heading}</Badge>
        </span>
      </div>

      <header className="flex flex-col gap-3 border-b border-line pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                "rounded-md border px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.1em]",
                DIFFICULTY_STYLES[mission.difficulty],
              )}
            >
              {mission.difficulty}
            </span>
            <Badge variant="ghost">{mission.category}</Badge>
            <span className="flex items-center gap-1 font-mono text-[9px] text-ink-3">
              <Clock3 className="size-2.5" /> {mission.minutes} min
            </span>
            <span className="flex items-center gap-1 font-mono text-[9px] text-ink-3">
              <ShieldCheck className="size-2.5" /> {mission.checks.length} checks
            </span>
          </div>
          <h1 className="mt-1.5 text-[23px] font-semibold tracking-[-0.03em] text-ink sm:text-[28px]">
            {mission.title}
          </h1>
          <p className="mt-0.5 text-[12px] text-ink-2">{mission.subtitle}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={() => setSolutionOpen(true)}>
            <Lightbulb className="size-3" /> Solution
          </Button>
          <Button variant="secondary" size="sm" onClick={resetMission}>
            <RotateCcw className="size-3" /> Reset
          </Button>
          <Button size="sm" onClick={runChecks}>
            <Play className="size-3" /> Run checks
          </Button>
        </div>
      </header>

      {notice && (
        <div
          className={cn(
            "mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px]",
            notice.tone === "accent"
              ? "border-accent/25 bg-accent/[0.06] text-accent"
              : notice.tone === "warning"
                ? "border-amber/25 bg-amber/[0.06] text-amber"
                : "border-red/25 bg-red/[0.06] text-red",
          )}
        >
          {notice.tone === "accent" ? (
            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          )}
          <span className="min-w-0 flex-1 leading-relaxed">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded p-0.5 opacity-70 hover:opacity-100"
            aria-label="Dismiss notice"
          >
            <X className="size-3" />
          </button>
        </div>
      )}

      <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-w-0">
          <div className="panel flex h-[700px] min-h-[520px] flex-col overflow-hidden">
            <OperationBanner repo={repo} onCommand={execute} />
            <div className="grid min-h-0 flex-1 lg:grid-cols-[190px_minmax(0,1fr)]">
              <aside className="hidden min-h-0 border-r border-line bg-surface/20 lg:block">
                <FileExplorer
                  files={files}
                  selectedPath={selectedPath}
                  onSelectFile={selectFile}
                  onCreate={() => setNewFileOpen(true)}
                  onDeleteFile={deleteFile}
                />
              </aside>

              <div className="flex min-h-0 flex-col">
                <div className="flex h-8 shrink-0 items-center gap-1 border-b border-line px-1.5">
                  {(
                    [
                      { id: "editor" as const, label: "Editor", icon: Code2 },
                      { id: "graph" as const, label: "Graph", icon: GitGraph },
                    ]
                  ).map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCenterTab(tab.id)}
                        aria-pressed={centerTab === tab.id}
                        className={cn(
                          "flex items-center gap-1.5 rounded-md px-2 py-1 text-[10.5px] transition-colors",
                          centerTab === tab.id
                            ? "bg-surface-2 text-ink"
                            : "text-ink-3 hover:bg-surface-2/60 hover:text-ink-2",
                        )}
                      >
                        <Icon className="size-3" /> {tab.label}
                      </button>
                    );
                  })}
                  <span className="ml-auto flex min-w-0 items-center gap-2">
                    <select
                      value={selectedPath ?? ""}
                      onChange={(event) => {
                        if (event.target.value) selectFile(event.target.value);
                      }}
                      className="max-w-[140px] rounded-md border border-line bg-inset px-1.5 py-0.5 font-mono text-[9px] text-ink-2 outline-none focus:border-accent/50 sm:max-w-[210px] lg:hidden"
                      aria-label="Open file"
                    >
                      <option value="">Select file…</option>
                      {files.map((file) => (
                        <option key={file.path} value={file.path}>
                          {file.path}
                        </option>
                      ))}
                    </select>
                    <span className="hidden items-center gap-1 font-mono text-[9px] text-ink-3 sm:flex">
                      <CircleDot className={cn("size-2.5", status.clean ? "text-accent" : "text-amber")} />
                      {status.clean ? "clean" : `${status.staged.length + status.unstaged.length + status.untracked.length} changes`}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setNewFileOpen(true)}
                      aria-label="Create a file"
                      title="Create a file"
                    >
                      <FileCode2 className="size-3.5" />
                    </Button>
                  </span>
                </div>

                <div className="min-h-0 flex-1">
                  {centerTab === "editor" ? (
                    <CodeEditor
                      path={selectedPath}
                      content={selectedContent}
                      onChange={updateFile}
                      onSave={updateFile}
                      onCreate={() => setNewFileOpen(true)}
                    />
                  ) : (
                    <div className="h-full">
                      <CommitGraph
                        repo={repo}
                        selectedCommit={selectedCommit}
                        onSelectCommit={setSelectedCommit}
                        limit={40}
                      />
                    </div>
                  )}
                </div>

                <div className="h-[245px] shrink-0 border-t border-line">
                  <div className="flex h-7 items-center gap-2 border-b border-line bg-surface/40 px-2.5">
                    <TerminalSquare className="size-3 text-accent" />
                    <span className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-ink-3">Terminal</span>
                    <span className="ml-auto font-mono text-[9px] text-ink-3">
                      {status.clean ? "working tree clean" : `${status.staged.length} staged · ${status.unstaged.length + status.untracked.length} unstaged`}
                    </span>
                  </div>
                  <div className="h-[calc(100%-1.75rem)]">
                    <Terminal
                      prompt={promptName}
                      path={promptPath}
                      history={history}
                      completions={completions}
                      socketKey={`mission-${mission.id}`}
                      onCommand={execute}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <aside className="min-w-0 space-y-2.5">
          <section className="panel p-3.5">
            <div className="flex items-center gap-2">
              <Target className="size-3.5 text-accent" />
              <h2 className="text-[12px] font-medium text-ink">Mission brief</h2>
              <span className="ml-auto font-mono text-[9px] text-ink-3">{commandCount} commands</span>
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-ink-2">{mission.context}</p>
            <div className="mt-2.5 rounded-lg border border-accent/15 bg-accent/[0.04] p-2.5">
              <p className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-accent/80">Objective</p>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-2">{mission.objective}</p>
            </div>
            <div className="mt-2.5 rounded-lg border border-line bg-inset/60 p-2.5">
              <div className="flex items-center gap-1.5">
                <GitBranch className="size-3 text-violet" />
                <span className="truncate font-mono text-[9.5px] text-ink-2">{describeHead(repo)}</span>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1 text-center">
                <div>
                  <p className="font-mono text-[11px] text-ink">{Object.keys(repo.branches).length}</p>
                  <p className="text-[8px] uppercase tracking-[0.1em] text-ink-3">branches</p>
                </div>
                <div>
                  <p className="font-mono text-[11px] text-ink">{Object.keys(repo.commits).length}</p>
                  <p className="text-[8px] uppercase tracking-[0.1em] text-ink-3">commits</p>
                </div>
                <div>
                  <p className="font-mono text-[11px] text-ink">{Object.keys(repo.remotes).length}</p>
                  <p className="text-[8px] uppercase tracking-[0.1em] text-ink-3">remotes</p>
                </div>
              </div>
            </div>
          </section>

          <section className="panel p-3.5">
            <div className="flex items-center gap-2">
              <ListChecks className="size-3.5 text-accent" />
              <h2 className="text-[12px] font-medium text-ink">State checks</h2>
              <span className="ml-auto font-mono text-[9px] text-ink-3">
                {evaluation ? `${passedChecks}/${mission.checks.length}` : "not run"}
              </span>
            </div>
            <Progress value={checkProgress} className="mt-2" />
            <div className="mt-2.5 space-y-1.5">
              {mission.checks.map((check) => {
                const result = evaluation?.checks.find((item) => item.id === check.id);
                return (
                  <div key={check.id} className="flex items-start gap-2">
                    {result ? (
                      result.passed ? (
                        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-accent" />
                      ) : (
                        <X className="mt-0.5 size-3.5 shrink-0 text-red" />
                      )
                    ) : (
                      <Circle className="mt-0.5 size-3.5 shrink-0 text-ink-3/60" />
                    )}
                    <div className="min-w-0">
                      <p className={cn("text-[10.5px] leading-snug", result?.passed ? "text-ink-2" : "text-ink-3")}>
                        {check.label}
                      </p>
                      {result && !result.passed && result.detail && (
                        <p className="mt-0.5 text-[9.5px] leading-relaxed text-amber/80">{result.detail}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <Button variant="secondary" size="sm" className="mt-2.5 w-full" onClick={runChecks}>
              <Play className="size-3" /> Run checks
            </Button>
          </section>

          <section className="panel p-3.5">
            <div className="flex items-center gap-2">
              <Lightbulb className="size-3.5 text-amber" />
              <h2 className="text-[12px] font-medium text-ink">Hints</h2>
              <span className="ml-auto font-mono text-[9px] text-ink-3">
                {hintsShown}/{mission.hints.length}
              </span>
            </div>
            <div className="mt-2 space-y-1.5">
              {mission.hints.slice(0, hintsShown).map((hint, index) => (
                <div key={hint} className="rounded-md border border-amber/15 bg-amber/[0.04] px-2.5 py-2">
                  <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-amber/70">Hint {index + 1}</p>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-ink-2">{hint}</p>
                </div>
              ))}
              {hintsShown === 0 && (
                <p className="text-[10.5px] leading-relaxed text-ink-3">
                  Try the mission first. Hints reveal one step at a time.
                </p>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="mt-2 w-full"
              disabled={hintsShown >= mission.hints.length}
              onClick={() => setHintsShown((count) => Math.min(mission.hints.length, count + 1))}
            >
              <Lightbulb className="size-3" />
              {hintsShown === 0
                ? "Reveal first hint"
                : hintsShown >= mission.hints.length
                  ? "All hints revealed"
                  : "Reveal next hint"}
            </Button>
          </section>

          <Button variant="outline" size="sm" className="w-full" onClick={() => setSolutionOpen(true)}>
            <ArrowRight className="size-3" /> View solution
          </Button>
        </aside>
      </div>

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
                className="mb-1.5 grid grid-cols-[auto_1fr_auto] items-center gap-2 rounded-lg border border-line bg-surface-2/50 px-2 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => cyclePlanAction(index)}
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
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-5"
                    onClick={() => movePlan(index, -1)}
                    disabled={index === 0}
                    aria-label="Move up"
                  >
                    <ChevronUp className="size-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-5"
                    onClick={() => movePlan(index, 1)}
                    disabled={index === planItems.length - 1}
                    aria-label="Move down"
                  >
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
            <Button onClick={applyPlan} disabled={planItems.every((item) => item.action === "drop")}>
              <GitCommitHorizontal /> Replay plan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={solutionOpen} onOpenChange={setSolutionOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Solution walkthrough</DialogTitle>
            <DialogDescription>
              A reference path, not a shortcut. Manual editor steps and interactive choices are still part of the
              exercise.
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[360px]">
            <div className="space-y-1.5 p-3">
              {mission.solution.map((step, index) => (
                <div key={`${step.command}-${index}`} className="rounded-lg border border-line bg-surface-2/40 p-2.5">
                  <div className="flex items-start gap-2">
                    <span className="grid size-5 shrink-0 place-items-center rounded-full border border-line bg-inset font-mono text-[8.5px] text-ink-3">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <code className="block break-words font-mono text-[10.5px] text-ink-2">{step.command}</code>
                      <p className="mt-1 text-[10px] leading-relaxed text-ink-3">{step.note}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copy(step.command)}
                      className="rounded p-1 text-ink-3 transition-colors hover:bg-elevated hover:text-ink"
                      aria-label={`Copy solution step ${index + 1}`}
                    >
                      {copied === step.command ? <Check className="size-3 text-accent" /> : <Copy className="size-3" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSolutionOpen(false)}>
              Close
            </Button>
            <Button variant="secondary" onClick={replaySolution}>
              <RotateCcw /> Replay commands
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={newFileOpen} onOpenChange={setNewFileOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New file</DialogTitle>
            <DialogDescription>Create a file in the mission working tree, then edit it in the code editor.</DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={newFilePath}
            onChange={(event) => setNewFilePath(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") createFile();
            }}
            placeholder="docs/notes.md"
            aria-label="New file path"
            className="font-mono text-[12px]"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setNewFileOpen(false)}>
              Cancel
            </Button>
            <Button onClick={createFile} disabled={!newFilePath.trim()}>
              Create file
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
