"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CircleDot,
  FileWarning,
  GitCommitHorizontal,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getStatus } from "@/lib/git-engine/repository";
import { describeHead } from "@/lib/git-engine/engine";
import type { GitRepository, StatusEntry } from "@/lib/git-engine/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

function StatusRow({
  entry,
  kind,
  onCommand,
  onOpenFile,
}: {
  entry: { path: string; code: StatusEntry["code"] | "?" };
  kind: "staged" | "unstaged" | "untracked" | "conflict";
  onCommand: (command: string) => void;
  onOpenFile?: (path: string) => void;
}) {
  const color =
    entry.code === "A" || entry.code === "?"
      ? "text-accent"
      : entry.code === "D" || entry.code === "U"
        ? "text-red"
        : "text-amber";
  return (
    <div className="group flex items-center gap-1.5 rounded-md px-1.5 py-[3px] hover:bg-surface-2">
      <span className={cn("w-3 shrink-0 text-center font-mono text-[10px] font-semibold", color)}>
        {entry.code}
      </span>
      <button
        type="button"
        onClick={() => onOpenFile?.(entry.path)}
        className="min-w-0 flex-1 truncate text-left font-mono text-[10.5px] text-ink-2 hover:text-ink"
        title={entry.path}
      >
        {entry.path}
      </button>
      <div className="hidden items-center gap-0.5 group-hover:flex">
        {kind === "staged" && (
          <Button
            variant="ghost"
            size="icon"
            className="size-5"
            title="Unstage"
            onClick={() => onCommand(`git restore --staged ${entry.path}`)}
          >
            <Minus className="size-3" />
          </Button>
        )}
        {(kind === "unstaged" || kind === "untracked") && (
          <Button
            variant="ghost"
            size="icon"
            className="size-5"
            title="Stage"
            onClick={() => onCommand(`git add ${entry.path}`)}
          >
            <Plus className="size-3" />
          </Button>
        )}
        {kind === "unstaged" && (
          <Button
            variant="ghost"
            size="icon"
            className="size-5 text-ink-3 hover:text-red"
            title="Discard working tree changes"
            onClick={() => onCommand(`git restore ${entry.path}`)}
          >
            <RotateCcw className="size-3" />
          </Button>
        )}
        {kind === "conflict" && (
          <Button
            variant="ghost"
            size="icon"
            className="size-5"
            title="Mark resolved (stage)"
            onClick={() => onCommand(`git add ${entry.path}`)}
          >
            <Check className="size-3" />
          </Button>
        )}
      </div>
    </div>
  );
}

export function StatusPanel({
  repo,
  onCommand,
  onOpenFile,
}: {
  repo: GitRepository;
  onCommand: (command: string) => void;
  onOpenFile?: (path: string) => void;
}) {
  const status = useMemo(() => getStatus(repo), [repo]);
  const [message, setMessage] = useState("");
  const operation = status.operation;

  const stagedCount = status.staged.length;
  const changedCount = status.unstaged.length;
  const untrackedCount = status.untracked.length;

  function commit() {
    if (!message.trim()) return;
    onCommand(`git add -A`);
    onCommand(`git commit -m "${message.replace(/"/g, '\\"')}"`);
    setMessage("");
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-line px-2.5 py-2">
        <div className="flex items-center gap-1.5">
          <CircleDot className={cn("size-3.5", status.clean ? "text-accent" : "text-amber")} />
          <span className="truncate text-[11.5px] font-medium text-ink">{describeHead(repo)}</span>
          <div className="ml-auto flex items-center gap-1 font-mono text-[9px]">
            {status.upstream && (
              <span className="flex items-center gap-1.5 text-ink-3">
                {status.ahead > 0 && (
                  <span className="flex items-center text-accent">
                    <ArrowUp className="size-2.5" />
                    {status.ahead}
                  </span>
                )}
                {status.behind > 0 && (
                  <span className="flex items-center text-blue">
                    <ArrowDown className="size-2.5" />
                    {status.behind}
                  </span>
                )}
                {status.ahead === 0 && status.behind === 0 && <Check className="size-3 text-accent" />}
              </span>
            )}
          </div>
        </div>
        <p className="mt-0.5 font-mono text-[9px] text-ink-3">
          {status.clean
            ? "nothing to commit, working tree clean"
            : `${stagedCount} staged · ${changedCount + untrackedCount} unstaged`}
        </p>
      </div>

      {operation && (
        <div className="flex items-start gap-2 border-b border-amber/20 bg-amber/[0.06] px-2.5 py-2">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber" />
          <div className="min-w-0 text-[10px] leading-relaxed text-amber/90">
            <p className="font-medium capitalize">{operation} in progress</p>
            <p className="text-ink-3">
              {operation === "merge" && "Resolve conflicts, stage them, then commit or abort."}
              {operation === "rebase" && "Resolve each step, stage, then git rebase --continue."}
              {operation === "cherry-pick" && "Resolve, stage, then git cherry-pick --continue."}
              {operation === "revert" && "Resolve, stage, then git revert --continue."}
              {operation === "bisect" && "Mark the current commit good or bad."}
            </p>
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {status.conflicts.length > 0 && (
          <section className="mb-3">
            <p className="mb-1 flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.14em] text-red">
              <FileWarning className="size-3" /> Conflicts
            </p>
            {status.conflicts.map((path) => (
              <StatusRow key={path} entry={{ path, code: "U" }} kind="conflict" onCommand={onCommand} onOpenFile={onOpenFile} />
            ))}
          </section>
        )}

        {status.staged.length > 0 && (
          <section className="mb-3">
            <p className="mb-1 font-mono text-[9px] uppercase tracking-[0.14em] text-accent">
              Staged · {status.staged.length}
            </p>
            {status.staged.map((entry) => (
              <StatusRow key={entry.path} entry={entry} kind="staged" onCommand={onCommand} onOpenFile={onOpenFile} />
            ))}
          </section>
        )}

        {status.unstaged.length > 0 && (
          <section className="mb-3">
            <p className="mb-1 font-mono text-[9px] uppercase tracking-[0.14em] text-amber">
              Changes · {status.unstaged.length}
            </p>
            {status.unstaged.map((entry) => (
              <StatusRow key={entry.path} entry={entry} kind="unstaged" onCommand={onCommand} onOpenFile={onOpenFile} />
            ))}
          </section>
        )}

        {status.untracked.length > 0 && (
          <section className="mb-3">
            <p className="mb-1 font-mono text-[9px] uppercase tracking-[0.14em] text-blue">
              Untracked · {status.untracked.length}
            </p>
            {status.untracked.map((path) => (
              <StatusRow key={path} entry={{ path, code: "?" }} kind="untracked" onCommand={onCommand} onOpenFile={onOpenFile} />
            ))}
          </section>
        )}

        {status.clean && status.conflicts.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-3 py-6 text-center">
            <div className="grid size-8 place-items-center rounded-full border border-accent/25 bg-accent/10">
              <Check className="size-4 text-accent" />
            </div>
            <p className="text-[11px] leading-relaxed text-ink-3">
              Everything is committed. Edit a file, then stage it to see the three trees move.
            </p>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-line p-2.5">
        <div className="mb-1 flex items-center justify-between">
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-3">Commit</span>
          {status.clean && <Badge variant="ghost">no changes</Badge>}
        </div>
        <Input
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") commit();
          }}
          placeholder="feat: describe the change"
          className="h-8 font-mono text-[11px]"
          aria-label="Commit message"
        />
        <div className="mt-1.5 flex gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            className="h-7 flex-1 text-[11px]"
            onClick={() => onCommand("git add -A")}
            disabled={status.clean}
          >
            <Plus className="size-3" /> Stage all
          </Button>
          <Button
            size="sm"
            className="h-7 flex-1 text-[11px]"
            onClick={commit}
            disabled={!message.trim() || status.clean}
          >
            <GitCommitHorizontal className="size-3" /> Commit
          </Button>
        </div>
        <div className="mt-1.5 flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-6 flex-1 px-1 text-[9.5px] text-ink-3"
            onClick={() => onCommand("git stash push -u -m \"wip\"")}
            disabled={status.clean}
          >
            <Sparkles className="size-2.5" /> Stash
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 flex-1 px-1 text-[9.5px] text-ink-3"
            onClick={() => onCommand("git restore .")}
            disabled={status.clean}
          >
            <Undo2 className="size-2.5" /> Discard
          </Button>
        </div>
      </div>
    </div>
  );
}

export function OperationBanner({
  repo,
  onCommand,
}: {
  repo: GitRepository;
  onCommand: (command: string) => void;
}) {
  if (repo.mergeState) {
    return (
      <div className="flex items-center gap-2 border-b border-amber/25 bg-amber/[0.07] px-3 py-1.5 text-[10.5px] text-amber">
        <AlertTriangle className="size-3.5 shrink-0" />
        <span className="truncate">
          Merge from {repo.mergeState.sourceRef} paused
          {repo.mergeState.conflicts.length > 0
            ? ` · ${repo.mergeState.conflicts.length} conflict${repo.mergeState.conflicts.length === 1 ? "" : "s"}`
            : ""}
        </span>
        <div className="ml-auto flex gap-1">
          <Button variant="ghost" size="sm" className="h-6 text-[10px]" onClick={() => onCommand("git merge --continue")}>
            Continue
          </Button>
          <Button variant="ghost" size="sm" className="h-6 text-[10px] text-red" onClick={() => onCommand("git merge --abort")}>
            Abort
          </Button>
        </div>
      </div>
    );
  }
  if (repo.rebaseState) {
    return (
      <div className="flex items-center gap-2 border-b border-violet/25 bg-violet/[0.07] px-3 py-1.5 text-[10.5px] text-violet">
        <GitCommitHorizontal className="size-3.5 shrink-0" />
        <span className="truncate">
          Rebasing onto {repo.rebaseState.upstreamRef} · {repo.rebaseState.remaining.length} remaining
        </span>
        <div className="ml-auto flex gap-1">
          <Button variant="ghost" size="sm" className="h-6 text-[10px]" onClick={() => onCommand("git rebase --continue")}>
            Continue
          </Button>
          <Button variant="ghost" size="sm" className="h-6 text-[10px] text-red" onClick={() => onCommand("git rebase --abort")}>
            Abort
          </Button>
        </div>
      </div>
    );
  }
  if (repo.bisectState) {
    return (
      <div className="flex items-center gap-2 border-b border-blue/25 bg-blue/[0.07] px-3 py-1.5 text-[10.5px] text-blue">
        <CircleDot className="size-3.5 shrink-0" />
        <span className="truncate">
          Bisect step {repo.bisectState.steps} · {repo.bisectState.good.length} good · {repo.bisectState.bad.length} bad
        </span>
        <div className="ml-auto flex gap-1">
          <Button variant="ghost" size="sm" className="h-6 text-[10px]" onClick={() => onCommand("git bisect good")}>
            Good
          </Button>
          <Button variant="ghost" size="sm" className="h-6 text-[10px]" onClick={() => onCommand("git bisect bad")}>
            Bad
          </Button>
          <Button variant="ghost" size="sm" className="h-6 text-[10px] text-red" onClick={() => onCommand("git bisect reset")}>
            Reset
          </Button>
        </div>
      </div>
    );
  }
  return null;
}
