"use client";

import { useMemo } from "react";
import { ArrowUpRight, GitBranch, GitCommitHorizontal, Trash2 } from "lucide-react";
import { cn, relativeTime } from "@/lib/utils";
import { branchSummaries, describeHead } from "@/lib/git-engine/engine";
import { headCommitHash, upstreamStatus } from "@/lib/git-engine/repository";
import type { GitRepository } from "@/lib/git-engine/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function BranchList({
  repo,
  onCommand,
}: {
  repo: GitRepository;
  onCommand: (command: string) => void;
}) {
  const branches = useMemo(() => branchSummaries(repo), [repo]);
  const head = headCommitHash(repo);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-line px-2.5">
        <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">Branches</span>
        <Badge variant="ghost">{branches.length}</Badge>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
        {branches.map((branch) => {
          const isRemote = branch.name.startsWith("origin/");
          const aheadBehind = upstreamStatus(repo);
          const current = branch.current;
          return (
            <div
              key={branch.name}
              className={cn(
                "group flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] transition-colors",
                current ? "bg-surface-2 text-ink" : "text-ink-2 hover:bg-surface-2",
              )}
            >
              <GitBranch className={cn("size-3.5 shrink-0", current ? "text-accent" : "text-ink-3")} />
              <button
                type="button"
                onClick={() => onCommand(`git switch ${branch.name}`)}
                disabled={current}
                className={cn("min-w-0 flex-1 truncate text-left", current && "cursor-default")}
                title={current ? "Current branch" : `Switch to ${branch.name}`}
              >
                {branch.name}
              </button>
              {current && <span className="size-1.5 rounded-full bg-accent" />}
              {current && (aheadBehind.ahead > 0 || aheadBehind.behind > 0) && (
                <span className="font-mono text-[8.5px] text-ink-3">
                  {aheadBehind.ahead > 0 && `↑${aheadBehind.ahead}`}
                  {aheadBehind.behind > 0 && ` ↓${aheadBehind.behind}`}
                </span>
              )}
              {!current && !isRemote && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="hidden size-5 text-ink-3 hover:text-red group-hover:inline-flex"
                      onClick={() => onCommand(`git branch -d ${branch.name}`)}
                      aria-label={`Delete ${branch.name}`}
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Delete branch (safe)</TooltipContent>
                </Tooltip>
              )}
            </div>
          );
        })}
        {branches.length === 0 && (
          <p className="px-2 py-4 text-[10.5px] leading-relaxed text-ink-3">
            No branches yet. Make a commit to create the first one.
          </p>
        )}
      </div>
      <div className="shrink-0 border-t border-line px-2.5 py-2">
        <div className="flex items-center justify-between font-mono text-[9px] text-ink-3">
          <span className="truncate">{describeHead(repo)}</span>
          {head && <span>{head.slice(0, 7)}</span>}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="mt-1 h-6 w-full justify-start px-1.5 text-[10px] text-ink-3"
          onClick={() => onCommand("git switch -c feature/new-branch")}
        >
          <ArrowUpRight className="size-3" /> New branch from HEAD
        </Button>
      </div>
    </div>
  );
}

export function CommitSummary({ repo, hash }: { repo: GitRepository; hash: string }) {
  const commit = repo.commits[hash];
  if (!commit) return null;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] text-ink-2">
        <GitCommitHorizontal className="size-3.5 text-accent" />
        <span className="truncate">{commit.message.split("\n")[0]}</span>
      </div>
      <p className="font-mono text-[9px] text-ink-3">
        {commit.author.name} · {relativeTime(commit.timestamp)}
      </p>
    </div>
  );
}
