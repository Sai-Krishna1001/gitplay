"use client";

import { useMemo } from "react";
import { Boxes, Clock3, Database, GitBranch, Globe2, Layers, Tag } from "lucide-react";
import { relativeTime } from "@/lib/utils";
import { shortHash } from "@/lib/git-engine/hash";
import { getStatus, headCommitHash } from "@/lib/git-engine/repository";
import type { GitRepository } from "@/lib/git-engine/types";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";

function Metric({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface-2/50 px-2.5 py-2">
      <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-3">{label}</p>
      <p className="mt-0.5 font-mono text-[13px] text-ink">{value}</p>
      {hint && <p className="mt-0.5 text-[9.5px] text-ink-3">{hint}</p>}
    </div>
  );
}

export function InternalsPanel({ repo }: { repo: GitRepository }) {
  const status = useMemo(() => getStatus(repo), [repo]);
  const head = headCommitHash(repo);
  const headCommit = head ? repo.commits[head] : null;
  const reflog = repo.reflog.slice(0, 12);

  return (
    <ScrollArea className="h-full">
      <div className="space-y-4 p-3">
        <section>
          <p className="mb-1.5 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
            <Database className="size-3" /> Repository
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <Metric label="Commits" value={Object.keys(repo.commits).length} />
            <Metric label="Index" value={Object.keys(repo.index).length} hint="tracked paths" />
            <Metric label="Branches" value={Object.keys(repo.branches).length} />
            <Metric label="Tags" value={Object.keys(repo.tags).length} />
            <Metric label="Stashes" value={repo.stashes.length} />
            <Metric label="Commands" value={repo.commandCount} />
          </div>
        </section>

        <section>
          <p className="mb-1.5 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
            <Layers className="size-3" /> HEAD
          </p>
          <div className="rounded-lg border border-line bg-inset/60 p-2.5">
            {repo.head.type === "branch" ? (
              <>
                <p className="font-mono text-[10.5px] text-accent">
                  refs/heads/{repo.head.branch}
                </p>
                <p className="mt-1 font-mono text-[9.5px] text-ink-3">
                  {head ? `${shortHash(head)} · ${headCommit?.message.split("\n")[0] ?? ""}` : "unborn branch"}
                </p>
              </>
            ) : (
              <>
                <p className="font-mono text-[10.5px] text-amber">detached HEAD</p>
                <p className="mt-1 font-mono text-[9.5px] text-ink-3">{shortHash(repo.head.commit)}</p>
              </>
            )}
            <Separator className="my-2" />
            <div className="flex flex-wrap gap-1">
              <Badge variant={status.clean ? "accent" : "amber"}>
                {status.clean ? "clean" : "dirty"}
              </Badge>
              {status.operation && <Badge variant="violet">{status.operation}</Badge>}
              {headCommit && <Badge variant="ghost">tree {headCommit.tree.slice(0, 8)}</Badge>}
            </div>
          </div>
        </section>

        <section>
          <p className="mb-1.5 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
            <GitBranch className="size-3" /> Refs
          </p>
          <div className="space-y-0.5">
            {Object.values(repo.branches)
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((branch) => (
                <div
                  key={branch.name}
                  className="flex items-center justify-between rounded px-1.5 py-0.5 font-mono text-[10px] hover:bg-surface-2"
                >
                  <span className="truncate text-ink-2">{branch.name}</span>
                  <span className="text-ink-3">{shortHash(branch.commit)}</span>
                </div>
              ))}
            {Object.entries(repo.remoteRefs).map(([name, hash]) => (
              <div
                key={name}
                className="flex items-center justify-between rounded px-1.5 py-0.5 font-mono text-[10px] hover:bg-surface-2"
              >
                <span className="flex min-w-0 items-center gap-1 truncate text-blue/80">
                  <Globe2 className="size-2.5 shrink-0" /> {name}
                </span>
                <span className="text-ink-3">{shortHash(hash)}</span>
              </div>
            ))}
            {Object.entries(repo.tags).map(([name, tag]) => (
              <div
                key={name}
                className="flex items-center justify-between rounded px-1.5 py-0.5 font-mono text-[10px] hover:bg-surface-2"
              >
                <span className="flex min-w-0 items-center gap-1 truncate text-amber/80">
                  <Tag className="size-2.5 shrink-0" /> {name}
                </span>
                <span className="text-ink-3">{shortHash(tag.commit)}</span>
              </div>
            ))}
          </div>
        </section>

        {repo.stashes.length > 0 && (
          <section>
            <p className="mb-1.5 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
              <Boxes className="size-3" /> Stash stack
            </p>
            {repo.stashes.map((stash, index) => (
              <div key={stash.id} className="rounded-md px-1.5 py-1 font-mono text-[10px] hover:bg-surface-2">
                <p className="truncate text-ink-2">stash@{`{${index}}`}: {stash.message}</p>
                <p className="text-[9px] text-ink-3">
                  on {stash.branch} · {relativeTime(stash.createdAt)}
                </p>
              </div>
            ))}
          </section>
        )}

        <section>
          <p className="mb-1.5 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
            <Clock3 className="size-3" /> Reflog
          </p>
          <div className="space-y-0.5">
            {reflog.length === 0 && <p className="px-1.5 text-[10px] text-ink-3">No movements recorded yet.</p>}
            {reflog.map((entry, index) => (
              <div key={entry.id} className="rounded px-1.5 py-1 font-mono text-[9.5px] hover:bg-surface-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-accent/80">HEAD@{`{${index}}`}</span>
                  <span className="text-ink-3">{entry.to ? shortHash(entry.to) : "0000000"}</span>
                  <span className="ml-auto text-[8.5px] text-ink-3">{relativeTime(entry.at)}</span>
                </div>
                <p className="truncate text-ink-3">{entry.message}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </ScrollArea>
  );
}
