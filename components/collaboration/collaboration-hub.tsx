"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Check,
  CheckCircle2,
  CircleDot,
  Cloud,
  FileDiff as FileDiffIcon,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  TerminalSquare,
  Users,
  X,
} from "lucide-react";
import { diffFileMaps, renderUnifiedDiff } from "@/lib/git-engine/diff";
import { runCommand } from "@/lib/git-engine/engine";
import { historyFrom, isAncestor, mergeBase } from "@/lib/git-engine/repository";
import { shortHash } from "@/lib/git-engine/hash";
import type { ActivityEvent, PullRequest } from "@/lib/git-engine/types";
import { useSimulation } from "@/lib/store/simulation-store";
import { cn, formatDateTime, initials, relativeTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const STATUS_STYLES: Record<PullRequest["status"], { label: string; className: string }> = {
  open: { label: "Open", className: "border-accent/30 bg-accent/10 text-accent" },
  approved: { label: "Approved", className: "border-blue/30 bg-blue/10 text-blue" },
  merged: { label: "Merged", className: "border-violet/30 bg-violet/10 text-violet" },
  closed: { label: "Closed", className: "border-red/30 bg-red/10 text-red" },
};

const ACTIVITY_STYLES: Record<string, { icon: typeof GitCommitHorizontal; className: string }> = {
  commit: { icon: GitCommitHorizontal, className: "border-accent/20 bg-accent/10 text-accent" },
  push: { icon: Cloud, className: "border-blue/20 bg-blue/10 text-blue" },
  pull: { icon: Cloud, className: "border-blue/20 bg-blue/10 text-blue" },
  fetch: { icon: Cloud, className: "border-blue/20 bg-blue/10 text-blue" },
  merge: { icon: GitMerge, className: "border-violet/20 bg-violet/10 text-violet" },
  rebase: { icon: GitCommitHorizontal, className: "border-violet/20 bg-violet/10 text-violet" },
  branch: { icon: GitBranch, className: "border-amber/20 bg-amber/10 text-amber" },
  conflict: { icon: AlertTriangle, className: "border-red/20 bg-red/10 text-red" },
  clone: { icon: Cloud, className: "border-blue/20 bg-blue/10 text-blue" },
  reset: { icon: RotateCcw, className: "border-red/20 bg-red/10 text-red" },
  revert: { icon: RotateCcw, className: "border-amber/20 bg-amber/10 text-amber" },
  stash: { icon: Boxes, className: "border-amber/20 bg-amber/10 text-amber" },
};

const REVIEW_FILTERS: { id: "attention" | "all" | "merged"; label: string }[] = [
  { id: "attention", label: "Needs review" },
  { id: "all", label: "All" },
  { id: "merged", label: "Merged" },
];

function commentId() {
  return `comment-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function CollaborationHub() {
  const router = useRouter();
  const sim = useSimulation((state) => state.sim);
  const switchDeveloper = useSimulation((state) => state.switchDeveloper);
  const updatePullRequests = useSimulation((state) => state.updatePullRequests);
  const [filter, setFilter] = useState<(typeof REVIEW_FILTERS)[number]["id"]>("attention");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [expandedPath, setExpandedPath] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "accent" | "error" | "warning"; text: string } | null>(null);

  const active =
    sim.developers.find((developer) => developer.id === sim.activeDeveloperId) ?? sim.developers[0];
  const openPrs = sim.pullRequests.filter((pr) => pr.status === "open" || pr.status === "approved");
  const visiblePullRequests = sim.pullRequests
    .filter((pr) => {
      if (filter === "all") return true;
      if (filter === "merged") return pr.status === "merged" || pr.status === "closed";
      return pr.status === "open" || pr.status === "approved";
    })
    .sort((a, b) => b.createdAt - a.createdAt);
  const selected =
    sim.pullRequests.find((pr) => pr.id === selectedId) ??
    visiblePullRequests[0] ??
    sim.pullRequests[0] ??
    null;

  const prContext = (() => {
    if (!selected) return null;
    const author = sim.developers.find((developer) => developer.id === selected.authorId);
    const repo = author?.repo;
    const source = repo?.branches[selected.sourceBranch];
    const target = repo?.branches[selected.targetBranch];
    const sourceTip = source?.commit ?? null;
    const targetTip = target?.commit ?? null;
    const base = repo && sourceTip && targetTip ? mergeBase(repo, sourceTip, targetTip) : null;
    const baseFiles =
      repo && base ? repo.commits[base]?.files ?? {} : repo && targetTip ? repo.commits[targetTip]?.files ?? {} : {};
    const sourceFiles = repo && sourceTip ? repo.commits[sourceTip]?.files ?? {} : {};
    const diffs = repo && sourceTip ? diffFileMaps(baseFiles, sourceFiles) : [];
    const commits =
      repo && sourceTip
        ? historyFrom(repo, [sourceTip], { limit: 100 })
            .filter((commit) => commit.hash !== base && (!base || !isAncestor(repo, commit.hash, base)))
            .sort((a, b) => a.timestamp - b.timestamp)
        : [];
    return {
      author,
      repo,
      source,
      target,
      sourceTip,
      targetTip,
      base,
      diffs,
      commits,
      sourceIsMerged: Boolean(repo && sourceTip && targetTip && isAncestor(repo, sourceTip, targetTip)),
      remoteTarget: sim.remote.branches[selected.targetBranch] ?? null,
    };
  })();

  const activity = [...sim.activity].sort((a, b) => b.at - a.at).slice(0, 9);
  const canReview = selected && selected.status !== "merged" && selected.status !== "closed";

  function submitReview(kind: "approve" | "request" | "comment" | "close") {
    if (!selected) return;
    if (kind === "request" && !commentDraft.trim()) return;
    if (kind === "comment" && !commentDraft.trim()) return;
    const body =
      commentDraft.trim() ||
      (kind === "approve"
        ? "Approved these changes."
        : kind === "close"
          ? "Closing this pull request."
          : "Changes requested.");
    const at = Date.now();
    updatePullRequests((next) => {
      const pr = next.pullRequests.find((item) => item.id === selected.id);
      if (!pr) return;
      pr.comments.push({
        id: commentId(),
        authorId: active.id,
        authorName: active.name,
        body,
        createdAt: at,
      });
      if (kind === "approve" && pr.status !== "merged" && pr.status !== "closed") pr.status = "approved";
      if (kind === "request" && pr.status !== "merged" && pr.status !== "closed") pr.status = "open";
      if (kind === "close" && pr.status !== "merged") pr.status = "closed";
    });
    setCommentDraft("");
    setNotice({
      tone: kind === "request" || kind === "close" ? "warning" : "accent",
      text:
        kind === "approve"
          ? `Approved #${selected.number}.`
          : kind === "request"
            ? `Changes requested on #${selected.number}.`
            : kind === "close"
              ? `Closed #${selected.number}.`
              : `Comment added to #${selected.number}.`,
    });
  }

  function mergePullRequest() {
    if (!selected || !prContext?.source || !prContext.target) return;
    const reviewer = active;
    let merged = false;
    let message = "";
    updatePullRequests((next) => {
      const pr = next.pullRequests.find((item) => item.id === selected.id);
      if (!pr) return;
      const author = next.developers.find((developer) => developer.id === pr.authorId);
      if (!author) {
        message = "The pull request author workspace is no longer available.";
        return;
      }
      const now = Date.now();
      const developerId = author.id;
      const remote = next.remote.name;
      const sourcePush = runCommand(next, `git push -u ${remote} ${pr.sourceBranch}`, {
        developerId,
        now,
      });
      if (!sourcePush.ok) {
        message = sourcePush.lines.map((line) => line.text).join(" ").slice(0, 260);
        return;
      }
      const targetSwitch = runCommand(next, `git switch ${pr.targetBranch}`, { developerId, now });
      if (!targetSwitch.ok) {
        message = targetSwitch.lines.map((line) => line.text).join(" ").slice(0, 260);
        return;
      }
      const pull = runCommand(next, `git pull ${remote} ${pr.targetBranch}`, { developerId, now });
      if (!pull.ok) {
        message = pull.lines.map((line) => line.text).join(" ").slice(0, 260);
        return;
      }
      const merge = runCommand(next, `git merge --no-ff ${pr.sourceBranch}`, { developerId, now });
      if (!merge.ok) {
        message =
          merge.lines.map((line) => line.text).join(" ").slice(0, 300) ||
          "The merge paused. Resolve the conflict in the author's workspace.";
        return;
      }
      const push = runCommand(next, `git push ${remote} ${pr.targetBranch}`, { developerId, now });
      if (!push.ok) {
        message = push.lines.map((line) => line.text).join(" ").slice(0, 260);
        return;
      }
      pr.status = "merged";
      pr.mergedAt = now;
      pr.comments.push({
        id: commentId(),
        authorId: reviewer.id,
        authorName: reviewer.name,
        body: `Merged ${pr.sourceBranch} into ${pr.targetBranch}.`,
        createdAt: now,
      });
      merged = true;
      message = `Merged #${pr.number} into ${pr.targetBranch} and pushed to ${remote}.`;
    });
    setNotice({ tone: merged ? "accent" : "error", text: message || "Merge did not complete." });
  }

  function openAuthorWorkspace() {
    if (!selected) return;
    switchDeveloper(selected.authorId);
    router.push("/playground");
  }

  return (
    <div className="mx-auto max-w-[1420px] px-4 py-6 sm:px-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow flex items-center gap-1.5">
            <Users className="size-3" /> Team workspace
          </p>
          <h1 className="mt-1.5 text-[26px] font-semibold tracking-[-0.03em] text-ink sm:text-[31px]">
            Collaboration hub
          </h1>
          <p className="mt-1.5 max-w-2xl text-[12.5px] leading-relaxed text-ink-2">
            Review pull requests across three developer clones, leave real review comments, and merge through the
            same shared remote the playground uses.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex -space-x-1.5">
            {sim.developers.map((developer) => (
              <span
                key={developer.id}
                title={`${developer.name} · ${developer.role}`}
                className={cn(
                  "grid size-8 place-items-center rounded-full border-2 border-base text-[9.5px] font-semibold text-[#07100c]",
                  developer.id === sim.activeDeveloperId && "ring-2 ring-accent/50",
                )}
                style={{ background: developer.color }}
              >
                {initials(developer.name)}
              </span>
            ))}
          </div>
          <Badge variant={openPrs.length > 0 ? "amber" : "accent"}>
            <GitPullRequest className="size-3" /> {openPrs.length} awaiting review
          </Badge>
        </div>
      </header>

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { label: "Open PRs", value: openPrs.length, hint: "across the team", icon: GitPullRequest },
          { label: "Remote branches", value: Object.keys(sim.remote.branches).length, hint: "origin", icon: GitBranch },
          { label: "Developers", value: sim.developers.length, hint: "shared simulation", icon: Users },
          { label: "Activity", value: sim.activity.length, hint: "recorded events", icon: CircleDot },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="panel flex items-start gap-2.5 p-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-md border border-line bg-surface-2 text-ink-3">
                <Icon className="size-3.5" />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-ink-3">{stat.label}</p>
                <p className="mt-0.5 text-[17px] font-semibold leading-none text-ink">{stat.value}</p>
                <p className="mt-1 truncate text-[9.5px] text-ink-3">{stat.hint}</p>
              </div>
            </div>
          );
        })}
      </div>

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

      <div className="mt-3 grid gap-3 xl:grid-cols-[250px_minmax(0,1fr)_285px]">
        <div className="space-y-3">
          <section className="panel overflow-hidden">
            <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
              <Users className="size-3.5 text-accent" />
              <h2 className="text-[12px] font-medium text-ink">Team</h2>
              <span className="ml-auto font-mono text-[9px] text-ink-3">{active.name.split(" ")[0]}</span>
            </div>
            <div className="space-y-1 p-1.5">
              {sim.developers.map((developer) => {
                const isActive = developer.id === sim.activeDeveloperId;
                const branches = Object.keys(developer.repo.branches).length;
                const head = developer.repo.head.type === "branch" ? developer.repo.head.branch : "detached";
                return (
                  <button
                    key={developer.id}
                    type="button"
                    onClick={() => switchDeveloper(developer.id)}
                    aria-pressed={isActive}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors",
                      isActive ? "bg-accent/[0.08] shadow-[inset_0_0_0_1px_rgba(62,224,161,0.14)]" : "hover:bg-surface-2",
                    )}
                  >
                    <span
                      className="grid size-7 shrink-0 place-items-center rounded-md text-[9px] font-semibold text-[#07100c]"
                      style={{ background: developer.color }}
                    >
                      {initials(developer.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11.5px] text-ink">{developer.name}</span>
                      <span className="block truncate font-mono text-[8.5px] text-ink-3">
                        {head} · {branches} branch{branches === 1 ? "" : "es"}
                      </span>
                    </span>
                    {isActive && <Check className="size-3 text-accent" />}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="panel overflow-hidden">
            <div className="border-b border-line px-3 py-2.5">
              <div className="flex items-center gap-2">
                <GitPullRequest className="size-3.5 text-accent" />
                <h2 className="text-[12px] font-medium text-ink">Pull requests</h2>
                <span className="ml-auto font-mono text-[9px] text-ink-3">{sim.pullRequests.length}</span>
              </div>
              <div className="mt-2 flex gap-0.5 rounded-md border border-line bg-inset p-0.5">
                {REVIEW_FILTERS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    aria-pressed={filter === item.id}
                    className={cn(
                      "flex-1 rounded px-1 py-0.5 text-[9px] transition-colors",
                      filter === item.id ? "bg-elevated text-ink" : "text-ink-3 hover:text-ink-2",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="max-h-[440px] overflow-y-auto p-1.5">
              {visiblePullRequests.length === 0 ? (
                <div className="px-3 py-8 text-center">
                  <CheckCircle2 className="mx-auto size-5 text-accent/60" />
                  <p className="mt-2 text-[11px] text-ink-3">Nothing in this queue.</p>
                </div>
              ) : (
                visiblePullRequests.map((pr) => {
                  const style = STATUS_STYLES[pr.status];
                  const isSelected = selected?.id === pr.id;
                  return (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(pr.id);
                        setExpandedPath(null);
                      }}
                      className={cn(
                        "mb-1 w-full rounded-lg border px-2.5 py-2 text-left transition-colors last:mb-0",
                        isSelected
                          ? "border-accent/25 bg-accent/[0.06]"
                          : "border-transparent hover:border-line hover:bg-surface-2/70",
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={cn("rounded border px-1 py-0.5 font-mono text-[8px] uppercase", style.className)}>
                          {style.label}
                        </span>
                        <span className="font-mono text-[8.5px] text-ink-3">#{pr.number}</span>
                        <span className="ml-auto font-mono text-[8px] text-ink-3">
                          {pr.comments.length} comment{pr.comments.length === 1 ? "" : "s"}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[11.5px] font-medium text-ink">{pr.title}</p>
                      <p className="mt-0.5 truncate font-mono text-[8.5px] text-ink-3">
                        {pr.sourceBranch} → {pr.targetBranch}
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5 text-[9px] text-ink-3">
                        <span>{pr.authorName}</span>
                        <span>·</span>
                        <span>{formatDateTime(pr.createdAt)}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        </div>

        <div className="min-w-0">
          {!selected ? (
            <div className="panel flex h-full min-h-[360px] flex-col items-center justify-center gap-2 p-6 text-center">
              <GitPullRequest className="size-6 text-ink-3/60" />
              <p className="text-[13px] font-medium text-ink-2">No pull request selected</p>
              <p className="max-w-sm text-[11px] leading-relaxed text-ink-3">
                Choose a pull request from the queue to inspect its commits, changed files, and review thread.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <section className="panel overflow-hidden">
                <div className="border-b border-line p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={cn("rounded border px-1.5 py-0.5 font-mono text-[8.5px] uppercase", STATUS_STYLES[selected.status].className)}>
                          {STATUS_STYLES[selected.status].label}
                        </span>
                        <span className="font-mono text-[9px] text-ink-3">#{selected.number}</span>
                        <span className="font-mono text-[9px] text-ink-3">opened {formatDateTime(selected.createdAt)}</span>
                      </div>
                      <h2 className="mt-1.5 text-[18px] font-semibold tracking-[-0.02em] text-ink">{selected.title}</h2>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-ink-3">
                        <span className="text-ink-2">{selected.authorName}</span>
                        <span>wants to merge</span>
                        <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[9px] text-violet">
                          {selected.sourceBranch}
                        </code>
                        <ArrowRight className="size-3" />
                        <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[9px] text-blue">
                          {selected.targetBranch}
                        </code>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button variant="secondary" size="sm" onClick={openAuthorWorkspace}>
                        <TerminalSquare className="size-3" /> Author&apos;s clone
                      </Button>
                      <Button
                        size="sm"
                        onClick={mergePullRequest}
                        disabled={
                          !canReview ||
                          !prContext?.source ||
                          !prContext.target ||
                          selected.status === "merged" ||
                          selected.status === "closed"
                        }
                      >
                        <GitMerge className="size-3" /> Merge pull request
                      </Button>
                    </div>
                  </div>
                  <p className="mt-3 max-w-3xl whitespace-pre-line text-[11.5px] leading-relaxed text-ink-2">
                    {selected.body}
                  </p>
                  {prContext && (
                    <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-[9px] text-ink-3">
                      <span className="flex items-center gap-1">
                        <GitCommitHorizontal className="size-2.5" /> {prContext.commits.length} commit
                        {prContext.commits.length === 1 ? "" : "s"}
                      </span>
                      <span className="flex items-center gap-1">
                        <FileDiffIcon className="size-2.5" /> {prContext.diffs.length} file
                        {prContext.diffs.length === 1 ? "" : "s"}
                      </span>
                      {prContext.sourceIsMerged && (
                        <span className="flex items-center gap-1 text-accent">
                          <CheckCircle2 className="size-2.5" /> already contained in {selected.targetBranch}
                        </span>
                      )}
                      {prContext.remoteTarget && (
                        <span className="flex items-center gap-1">
                          <Cloud className="size-2.5" /> origin {shortHash(prContext.remoteTarget)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_240px]">
                  <div className="border-b border-line p-3 lg:border-b-0 lg:border-r">
                    <div className="mb-2 flex items-center gap-2">
                      <MessageSquare className="size-3.5 text-ink-3" />
                      <h3 className="text-[11.5px] font-medium text-ink">Review thread</h3>
                      <span className="ml-auto font-mono text-[9px] text-ink-3">{selected.comments.length}</span>
                    </div>
                    <div className="space-y-2">
                      {selected.comments.length === 0 ? (
                        <p className="rounded-lg border border-line bg-inset/50 px-3 py-4 text-center text-[10.5px] text-ink-3">
                          No comments yet. Start the review below.
                        </p>
                      ) : (
                        selected.comments.map((comment) => {
                          const author = sim.developers.find((developer) => developer.id === comment.authorId);
                          return (
                            <div key={comment.id} className="rounded-lg border border-line bg-surface-2/40 p-2.5">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="grid size-5 place-items-center rounded text-[8px] font-semibold text-[#07100c]"
                                  style={{ background: author?.color ?? "#6d7987" }}
                                >
                                  {initials(comment.authorName)}
                                </span>
                                <span className="text-[10.5px] font-medium text-ink-2">{comment.authorName}</span>
                                <span className="ml-auto font-mono text-[8.5px] text-ink-3">
                                  {relativeTime(comment.createdAt)}
                                </span>
                              </div>
                              {comment.path && (
                                <div className="mt-1.5 inline-flex rounded border border-line bg-inset px-1.5 py-0.5 font-mono text-[8.5px] text-ink-3">
                                  {comment.path}
                                  {comment.line ? `:${comment.line}` : ""}
                                </div>
                              )}
                              <p className="mt-1 text-[11px] leading-relaxed text-ink-2">{comment.body}</p>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="p-3">
                    <label htmlFor="review-comment" className="flex items-center gap-1.5 text-[10.5px] font-medium text-ink-2">
                      <Search className="size-3 text-ink-3" /> Add a review comment
                    </label>
                    <textarea
                      id="review-comment"
                      value={commentDraft}
                      onChange={(event) => setCommentDraft(event.target.value)}
                      placeholder="What should the author change or keep?"
                      rows={4}
                      className="mt-1.5 w-full resize-y rounded-lg border border-line bg-inset px-2.5 py-2 text-[11px] leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-3 hover:border-line-strong focus:border-accent/50"
                    />
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => submitReview("comment")}
                        disabled={!commentDraft.trim()}
                      >
                        <MessageSquare className="size-3" /> Comment
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => submitReview("request")}
                        disabled={!commentDraft.trim() || !canReview}
                      >
                        <RefreshCw className="size-3" /> Request changes
                      </Button>
                      <Button size="sm" onClick={() => submitReview("approve")} disabled={!canReview}>
                        <Check className="size-3" /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => submitReview("close")}
                        disabled={!canReview}
                      >
                        <X className="size-3" /> Close PR
                      </Button>
                    </div>
                    <p className="mt-2 text-[9px] leading-relaxed text-ink-3">
                      Merging runs <span className="font-mono text-ink-2">git push</span>,{" "}
                      <span className="font-mono text-ink-2">git pull</span>, and{" "}
                      <span className="font-mono text-ink-2">git merge --no-ff</span> in the author&apos;s clone.
                    </p>
                  </div>
                </div>
              </section>

              <section className="panel overflow-hidden">
                <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
                  <GitCommitHorizontal className="size-3.5 text-violet" />
                  <h3 className="text-[12px] font-medium text-ink">Commits in this PR</h3>
                  <span className="ml-auto font-mono text-[9px] text-ink-3">{prContext?.commits.length ?? 0}</span>
                </div>
                <div className="max-h-[200px] overflow-y-auto p-2">
                  {!prContext || prContext.commits.length === 0 ? (
                    <p className="px-2 py-4 text-center text-[10.5px] text-ink-3">No unique commits found.</p>
                  ) : (
                    prContext.commits.map((commit) => (
                      <div key={commit.hash} className="flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-surface-2/50">
                        <span className="mt-1 size-1.5 shrink-0 rounded-full bg-violet" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] text-ink-2">{commit.message}</p>
                          <p className="mt-0.5 font-mono text-[8.5px] text-ink-3">
                            {shortHash(commit.hash)} · {commit.author.name} · {relativeTime(commit.timestamp)}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="panel overflow-hidden">
                <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
                  <FileDiffIcon className="size-3.5 text-accent" />
                  <h3 className="text-[12px] font-medium text-ink">Files changed</h3>
                  <span className="ml-auto font-mono text-[9px] text-ink-3">{prContext?.diffs.length ?? 0}</span>
                </div>
                <div className="p-2">
                  {!prContext || prContext.diffs.length === 0 ? (
                    <p className="px-2 py-4 text-center text-[10.5px] text-ink-3">
                      No file differences between the merge base and this branch.
                    </p>
                  ) : (
                    prContext.diffs.map((diff) => (
                      <div key={diff.path} className="mb-1.5 overflow-hidden rounded-lg border border-line last:mb-0">
                        <button
                          type="button"
                          onClick={() => setExpandedPath((current) => (current === diff.path ? null : diff.path))}
                          aria-expanded={expandedPath === diff.path}
                          className="flex w-full items-center gap-2 border-b border-line bg-surface-2/60 px-2.5 py-1.5 text-left"
                        >
                          <FileDiffIcon className="size-3 text-ink-3" />
                          <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-ink-2">{diff.path}</span>
                          <span className="font-mono text-[9px] text-accent">+{diff.additions}</span>
                          <span className="font-mono text-[9px] text-red">-{diff.deletions}</span>
                        </button>
                        {expandedPath === diff.path && (
                          <pre className="max-h-[260px] overflow-auto bg-base/70 p-2 font-mono text-[9.5px] leading-[1.6]">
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
                        )}
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}
        </div>

        <aside className="space-y-3">
          <section className="panel overflow-hidden">
            <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
              <Cloud className="size-3.5 text-blue" />
              <h2 className="text-[12px] font-medium text-ink">Shared remote</h2>
              <Badge variant="blue" className="ml-auto">
                {sim.remote.name}
              </Badge>
            </div>
            <div className="p-3">
              <p className="truncate font-mono text-[9px] text-ink-3">{sim.remote.url}</p>
              <div className="mt-2.5 space-y-1">
                {Object.entries(sim.remote.branches)
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([branch, hash]) => (
                    <div key={branch} className="flex items-center gap-1.5 rounded-md border border-line bg-inset/60 px-2 py-1">
                      <GitBranch className="size-2.5 text-violet" />
                      <span className="truncate font-mono text-[9.5px] text-ink-2">{branch}</span>
                      <span className="ml-auto font-mono text-[8.5px] text-ink-3">{shortHash(hash)}</span>
                    </div>
                  ))}
              </div>
              <div className="mt-2 flex items-center justify-between font-mono text-[8.5px] text-ink-3">
                <span>{Object.keys(sim.remote.commits).length} commits</span>
                <span>{Object.keys(sim.remote.tags).length} tags</span>
              </div>
            </div>
          </section>

          <section className="panel overflow-hidden">
            <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
              <CircleDot className="size-3.5 text-accent" />
              <h2 className="text-[12px] font-medium text-ink">Team activity</h2>
              <span className="ml-auto font-mono text-[9px] text-ink-3">{activity.length}</span>
            </div>
            <div className="max-h-[430px] overflow-y-auto p-1.5">
              {activity.length === 0 ? (
                <p className="px-2 py-6 text-center text-[10.5px] text-ink-3">No activity recorded yet.</p>
              ) : (
                activity.map((event: ActivityEvent) => {
                  const style = ACTIVITY_STYLES[event.type] ?? ACTIVITY_STYLES.commit;
                  const Icon = style.icon;
                  return (
                    <div key={event.id} className="flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-surface-2/50">
                      <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded border", style.className)}>
                        <Icon className="size-2.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-[10px] leading-snug text-ink-2">{event.message}</p>
                        <p className="mt-0.5 truncate font-mono text-[8px] text-ink-3">
                          {event.developerName} · {relativeTime(event.at)}
                          {event.branch ? ` · ${event.branch}` : ""}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="rounded-xl border border-accent/20 bg-accent/[0.04] p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-accent">
              <ShieldCheck className="size-3.5" /> Real collaboration, simulated
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-ink-3">
              Every review action and merge updates the shared simulation. Open a developer&apos;s clone to inspect the
              resulting history.
            </p>
            <Button variant="ghost" size="sm" className="mt-2 h-6 px-1 text-[10px] text-accent" asChild>
              <a href="/playground">
                Open playground <ArrowUpRight className="size-3" />
              </a>
            </Button>
          </section>
        </aside>
      </div>
    </div>
  );
}
