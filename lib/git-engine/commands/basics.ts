import {
  diffFileMaps,
  diffStat,
  diffStatLines,
  renderDiffLines,
  type FileDiff,
} from "../diff";
import { shortHash } from "../hash";
import {
  aheadBehind,
  createCommit,
  currentBranchName,
  getStatus,
  headCommitHash,
  headFiles,
  historyFrom,
  isIgnored,
  moveHead,
  nextId,
  recordReflog,
  refDecorations,
  resolveRevision,
  untrackedFiles,
} from "../repository";
import { mergeTrees, unresolvedConflicts } from "../merge";
import type { GitRepository, StashEntry, StatusSummary } from "../types";
import {
  addActivity,
  blank,
  emitEvent,
  expandPaths,
  fail,
  isPathMatch,
  note,
  replaceWorkingTree,
  requireCommit,
  requireRepository,
  say,
  success,
  warn,
  type CommandContext,
  type CommandHandler,
  type HandlerResult,
} from "./shared";

function parseAuthor(value: string | undefined, ctx: CommandContext) {
  if (!value) return undefined;
  const match = value.match(/^(.*?)\s*<(.+)>$/);
  if (match) return { name: match[1]?.trim() || ctx.repo.config.userName, email: match[2] ?? "" };
  return { name: value, email: ctx.repo.config.userEmail };
}

function statusHeader(ctx: CommandContext, status: StatusSummary) {
  const repo = ctx.repo;
  if (status.detached) {
    say(ctx, `HEAD detached at ${shortHash(status.head)}`, "warning");
  } else {
    say(ctx, `On branch ${status.branch ?? "HEAD"}`);
  }

  if (repo.rebaseState) {
    say(
      ctx,
      `You are currently rebasing branch '${status.branch ?? "HEAD"}' on '${shortHash(repo.rebaseState.upstreamCommit)}'.`,
      "info",
    );
  } else if (repo.mergeState?.kind === "merge") {
    say(ctx, `You have unmerged paths.`, "warning");
    say(ctx, `  (fix conflicts and run "git commit")`, "muted");
    say(ctx, `  (use "git merge --abort" to abort the merge)`, "muted");
  } else if (repo.mergeState?.kind === "cherry-pick") {
    say(ctx, `You are currently cherry-picking commit ${shortHash(repo.mergeState.sourceCommit)}.`, "info");
  } else if (repo.mergeState?.kind === "revert") {
    say(ctx, `You are currently reverting commit ${shortHash(repo.mergeState.sourceCommit)}.`, "info");
  } else if (repo.bisectState) {
    say(ctx, `You are currently bisecting.`, "info");
  }

  if (status.upstream) {
    if (status.ahead > 0 && status.behind > 0) {
      say(
        ctx,
        `Your branch and '${status.upstream}' have diverged,\nand have ${status.ahead} and ${status.behind} different commits each, respectively.`,
        "warning",
      );
      say(ctx, `  (use "git pull" if you want to integrate the remote branch with yours)`, "muted");
    } else if (status.ahead > 0) {
      say(ctx, `Your branch is ahead of '${status.upstream}' by ${status.ahead} commit${status.ahead === 1 ? "" : "s"}.`);
      say(ctx, `  (use "git push" to publish your local commits)`, "muted");
    } else if (status.behind > 0) {
      say(ctx, `Your branch is behind '${status.upstream}' by ${status.behind} commit${status.behind === 1 ? "" : "s"}, and can be fast-forwarded.`);
      say(ctx, `  (use "git pull" to update your local branch)`, "muted");
    } else {
      say(ctx, `Your branch is up to date with '${status.upstream}'.`);
    }
  }

  if (status.staged.length === 0 && status.unstaged.length === 0 && status.untracked.length === 0 && status.conflicts.length === 0) {
    blank(ctx);
    if (repo.mergeState) {
      say(ctx, "All conflicts fixed but you are still merging.");
      say(ctx, `  (use "git commit" to conclude merge)`, "muted");
    } else if (repo.rebaseState) {
      say(ctx, "No conflicts. Ready to continue the rebase.");
      say(ctx, `  (use "git rebase --continue")`, "muted");
    } else {
      say(ctx, "nothing to commit, working tree clean");
    }
    return;
  }
  blank(ctx);

  if (status.conflicts.length > 0) {
    say(ctx, "Unmerged paths:", "warning");
    say(ctx, `  (use "git add <file>..." to mark resolution)`, "muted");
    for (const path of status.conflicts) {
      say(ctx, `\tboth modified:   ${path}`, "error");
    }
    blank(ctx);
  }

  if (status.staged.length > 0) {
    say(ctx, "Changes to be committed:");
    say(ctx, `  (use "git restore --staged <file>..." to unstage)`, "muted");
    for (const entry of status.staged) {
      const tone = entry.code === "A" ? "success" : entry.code === "D" ? "error" : "success";
      say(ctx, `\t${entry.label}:   ${entry.path}`, tone);
    }
    blank(ctx);
  }

  if (status.unstaged.length > 0) {
    say(ctx, "Changes not staged for commit:");
    say(ctx, `  (use "git add <file>..." to update what will be committed)`, "muted");
    say(ctx, `  (use "git restore <file>..." to discard changes in working directory)`, "muted");
    for (const entry of status.unstaged) {
      say(ctx, `\t${entry.label}:   ${entry.path}`, entry.code === "D" ? "error" : "warning");
    }
    blank(ctx);
  }

  if (status.untracked.length > 0) {
    say(ctx, "Untracked files:");
    say(ctx, `  (use "git add <file>..." to include in what will be committed)`, "muted");
    for (const path of status.untracked) {
      say(ctx, `\t${path}`, "info");
    }
    blank(ctx);
  }

  if (status.staged.length === 0 && status.conflicts.length === 0) {
    if (status.unstaged.length === 0 && status.untracked.length > 0) {
      say(ctx, "nothing added to commit but untracked files present (use \"git add\" to track)");
    } else {
      say(ctx, "no changes added to commit (use \"git add\" and/or \"git commit -a\")");
    }
  }
}

function shortStatus(ctx: CommandContext, status: StatusSummary) {
  if (argsBranchFlag(ctx)) {
    const tracking = status.upstream ? `...${status.upstream}` : "";
    const ahead = status.ahead ? ` [ahead ${status.ahead}]` : "";
    const behind = status.behind ? ` [behind ${status.behind}]` : "";
    say(ctx, `## ${status.branch ?? "HEAD"}${tracking}${ahead}${behind}`, "info");
  }
  const stagedMap = new Map(status.staged.map((entry) => [entry.path, entry.code]));
  const unstagedMap = new Map(status.unstaged.map((entry) => [entry.path, entry.code]));
  for (const path of status.conflicts) say(ctx, `UU ${path}`, "error");
  const paths = new Set([...stagedMap.keys(), ...unstagedMap.keys()]);
  for (const path of [...paths].sort()) {
    say(ctx, `${stagedMap.get(path) ?? " "}${unstagedMap.get(path) ?? " "} ${path}`);
  }
  for (const path of status.untracked) say(ctx, `?? ${path}`, "info");
}

function argsBranchFlag(ctx: CommandContext) {
  return ctx.meta.branchFlag === true;
}

export const status: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const status = getStatus(ctx.repo);
  if (args.has("-s", "--short", "--porcelain")) {
    ctx.meta.branchFlag = args.has("--branch", "-b");
    shortStatus(ctx, status);
  } else {
    statusHeader(ctx, status);
  }
  const count =
    status.staged.length + status.unstaged.length + status.untracked.length + status.conflicts.length;
  ctx.explanation =
    count === 0
      ? "The working tree, index, and HEAD all agree. Nothing would be included in a commit."
      : "Status compares three snapshots: HEAD (last commit), the index (staged), and the working tree (files on disk).";
  emitEvent(ctx, "file:write", "Status refreshed", { target: "working" });
  return {};
};

export const init: CommandHandler = (ctx) => {
  const branch = ctx.repo.config.defaultBranch;
  if (!ctx.repo.initialized) {
    ctx.repo.initialized = true;
  }
  if (!ctx.repo.branches[branch] && !headCommitHash(ctx.repo)) {
    ctx.repo.head = { type: "branch", branch };
  }
  const reinit = Object.keys(ctx.repo.commits).length > 0;
  if (reinit) {
    success(ctx, `Reinitialized existing Git repository in /home/${ctx.developer.id}/shop/.git/`);
  } else {
    success(ctx, `Initialized empty Git repository in /home/${ctx.developer.id}/shop/.git/`);
    ctx.repo.head = { type: "branch", branch };
  }
  ctx.explanation =
    "git init creates the hidden .git directory. HEAD points at an unborn branch until the first commit.";
  emitEvent(ctx, "repo:init", "Repository initialized", { target: "local" });
  return {};
};

function stageIgnored(ctx: CommandContext, ignored: string[]) {
  if (ignored.length === 0) return;
  say(ctx, "The following paths are ignored by one of your .gitignore files:", "error");
  for (const path of ignored) say(ctx, `\t${path}`, "error");
  say(ctx, `hint: Use -f if you really want to add them.`, "muted");
}

export const add: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const updateOnly = args.has("-u", "--update");
  const all = args.has("-A", "--all") || updateOnly;
  const force = args.has("-f", "--force");
  const dryRun = args.has("-n", "--dry-run");
  const patterns = all ? ["."] : args.positionals;

  if (patterns.length === 0) {
    say(ctx, "Nothing specified, nothing added.");
    note(ctx, "hint: Maybe you wanted to say 'git add .'?");
    return { ok: true };
  }

  const ignored: string[] = [];
  const staged: string[] = [];
  const removed: string[] = [];
  const resolved: string[] = [];
  const unmatched: string[] = [];

  for (const pattern of patterns) {
    const matches = expandPaths(ctx.repo, [pattern]);
    if (matches.length === 0) {
      if (pattern !== ".") unmatched.push(pattern);
      continue;
    }
    for (const path of matches) {
      const inWorking = Object.prototype.hasOwnProperty.call(ctx.repo.workingTree, path);
      const inIndex = Object.prototype.hasOwnProperty.call(ctx.repo.index, path);
      const inHead = Object.prototype.hasOwnProperty.call(headFiles(ctx.repo), path);
      const conflict = ctx.repo.conflicts.find((entry) => entry.path === path && !entry.resolved);

      if (conflict) {
        conflict.resolved = true;
        conflict.resolution = "manual";
        const content = ctx.repo.workingTree[path];
        if (content === undefined) delete ctx.repo.index[path];
        else ctx.repo.index[path] = content;
        resolved.push(path);
        emitEvent(ctx, "conflict:resolve", `Resolved ${path}`, {
          paths: [path],
          target: "index",
        });
        continue;
      }

      if (!inWorking && !inIndex && !inHead) continue;
      if (updateOnly && !inIndex && !inHead) continue;

      if (inWorking && !inIndex && isIgnored(path, ctx.repo.ignore) && !force) {
        ignored.push(path);
        continue;
      }

      if (!inWorking) {
        if (inIndex) {
          delete ctx.repo.index[path];
          removed.push(path);
        }
        continue;
      }

      const nextContent = ctx.repo.workingTree[path] ?? "";
      if (ctx.repo.index[path] !== nextContent || !inIndex) {
        ctx.repo.index[path] = nextContent;
        staged.push(path);
      }
    }
  }

  if (unmatched.length > 0 && staged.length === 0 && resolved.length === 0) {
    return fail(ctx, `fatal: pathspec '${unmatched[0]}' did not match any files`);
  }

  stageIgnored(ctx, ignored);

  if (dryRun) {
    for (const path of staged) say(ctx, `add '${path}'`, "muted");
  }

  if (staged.length === 0 && removed.length === 0 && resolved.length === 0 && ignored.length === 0) {
    note(ctx, "No changes to stage. The index already matches the working tree.");
  }
  ctx.explanation = resolved.length
    ? `Marked ${resolved.length} conflicted file${resolved.length === 1 ? "" : "s"} as resolved by copying the working tree version into the index.`
    : `Copied ${staged.length + removed.length} file${staged.length + removed.length === 1 ? "" : "s"} from the working tree into the index. Nothing is committed yet — staging is a separate snapshot.`;
  ctx.meta.staged = [...staged, ...removed, ...resolved];
  if (staged.length > 0) {
    emitEvent(ctx, "file:stage", `Staged ${staged.length} file(s)`, {
      paths: staged,
      target: "index",
    });
  }
  if (resolved.length > 0) {
    addActivity(ctx, "conflict", `Resolved ${resolved.length} conflict(s)`, {
      branch: currentBranchName(ctx.repo) ?? undefined,
    });
  }
  return { ok: true };
};

function requireNoUnresolved(ctx: CommandContext): HandlerResult | null {
  if (ctx.repo.conflicts.some((conflict) => !conflict.resolved)) {
    return fail(
      ctx,
      "error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add <file>' as appropriate.\nfatal: Exiting because of an unresolved conflict.",
    );
  }
  return null;
}

function commitSummaryLines(ctx: CommandContext, before: Record<string, string>, after: Record<string, string>) {
  const diffs = diffFileMaps(before, after);
  if (diffs.length === 0) return;
  const insertions = diffs.reduce((total, diff) => total + diff.additions, 0);
  const deletions = diffs.reduce((total, diff) => total + diff.deletions, 0);
  say(
    ctx,
    ` ${diffs.length} file${diffs.length === 1 ? "" : "s"} changed, ${insertions} insertion${insertions === 1 ? "" : "s"}(+), ${deletions} deletion${deletions === 1 ? "" : "s"}(-)`,
    "muted",
  );
}

export const commit: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const unresolved = requireNoUnresolved(ctx);
  if (unresolved) return unresolved;

  if (ctx.repo.rebaseState) {
    return fail(
      ctx,
      "fatal: You are in the middle of a rebase -- cannot commit.\nUse 'git rebase --continue' after resolving conflicts, or 'git rebase --abort'.",
    );
  }

  const stageAll = args.has("-a", "--all");
  if (stageAll) {
    const head = headFiles(ctx.repo);
    for (const path of new Set([...Object.keys(ctx.repo.index), ...Object.keys(head)])) {
      if (Object.prototype.hasOwnProperty.call(ctx.repo.workingTree, path)) {
        ctx.repo.index[path] = ctx.repo.workingTree[path] ?? "";
      } else {
        delete ctx.repo.index[path];
      }
    }
    emitEvent(ctx, "file:stage", "Staged tracked changes", { target: "index" });
  }

  const head = headCommitHash(ctx.repo);
  const oldHeadFiles = headFiles(ctx.repo);
  const stagedDiffs = diffFileMaps(oldHeadFiles, ctx.repo.index);
  const amend = args.has("--amend");
  const allowEmpty = args.has("--allow-empty");
  const merge = ctx.repo.mergeState;

  if (stagedDiffs.length === 0 && !amend && !allowEmpty && !merge) {
    say(ctx, `On branch ${currentBranchName(ctx.repo) ?? "HEAD"}`);
    const status = getStatus(ctx.repo);
    if (status.unstaged.length > 0 || status.untracked.length > 0) {
      say(ctx, "no changes added to commit (use \"git add\" and/or \"git commit -a\")");
    } else {
      say(ctx, "nothing to commit, working tree clean");
    }
    return { ok: false, exitCode: 1, explanation: "A commit only includes what is in the index. Stage files with git add first." };
  }

  const messageValues = args.allValues("-m", "--message");
  let message = messageValues.join("\n\n").trim();
  if (!message && amend && head && !args.has("--no-edit")) {
    message = ctx.repo.commits[head]?.message ?? "";
  }
  if (!message && merge) message = merge.message;
  if (!message) {
    return fail(
      ctx,
      "Aborting commit due to empty commit message.\nhint: Provide a message with -m \"your message\".",
    );
  }

  const author = parseAuthor(args.value("--author"), ctx);
  const parents: string[] = [];
  if (head) parents.push(head);

  if (merge && merge.kind === "merge" && !merge.squash) {
    parents.push(merge.sourceCommit);
  }

  if (amend && head) {
    const old = ctx.repo.commits[head];
    if (!old) return fail(ctx, "fatal: cannot amend: HEAD commit is missing");
    const amended = createCommit(ctx.repo, {
      message,
      files: ctx.repo.index,
      parents: old.parents,
      author: author ?? old.author,
      timestamp: ctx.now,
    });
    moveHead(ctx.repo, amended.hash, `commit (amend): ${message.split("\n")[0]}`, ctx.now);
    ctx.repo.index = { ...amended.files };
    ctx.repo.conflicts = [];
    ctx.repo.mergeState = null;
    say(ctx, `[${currentBranchName(ctx.repo) ?? "HEAD"} ${shortHash(amended.hash)}] ${message.split("\n")[0]}`, "success");
    commitSummaryLines(ctx, old.files, amended.files);
    warn(ctx, "warning: amending a commit creates a new hash. Avoid rewriting commits that others have pulled.");
    emitEvent(ctx, "commit:amend", "Amended last commit", {
      commit: amended.hash,
      branch: currentBranchName(ctx.repo) ?? undefined,
      target: "local",
    });
    addActivity(ctx, "commit", `Amended commit ${shortHash(amended.hash)}: ${message.split("\n")[0]}`, {
      branch: currentBranchName(ctx.repo) ?? undefined,
      commit: amended.hash,
    });
    ctx.explanation = "git commit --amend replaces the previous commit with a new one. The old commit stays in the reflog for recovery.";
    return { ok: true };
  }

  const newCommit = createCommit(ctx.repo, {
    message,
    files: ctx.repo.index,
    parents,
    author,
    timestamp: ctx.now,
  });

  if (!head) {
    const branch = currentBranchName(ctx.repo) ?? ctx.repo.config.defaultBranch;
    ctx.repo.branches[branch] = { name: branch, commit: newCommit.hash };
    ctx.repo.head = { type: "branch", branch };
    recordReflog(ctx.repo, {
      branch,
      from: null,
      to: newCommit.hash,
      message: `commit (initial): ${message.split("\n")[0]}`,
    }, ctx.now);
  } else if (merge && merge.kind === "merge") {
    moveHead(ctx.repo, newCommit.hash, `merge ${merge.sourceRef}: ${message.split("\n")[0]}`, ctx.now);
  } else {
    moveHead(ctx.repo, newCommit.hash, `commit: ${message.split("\n")[0]}`, ctx.now);
  }

  const wasMerge = merge?.kind === "merge";
  ctx.repo.index = { ...newCommit.files };
  ctx.repo.conflicts = [];
  ctx.repo.mergeState = null;
  ctx.repo.workingTree = { ...ctx.repo.workingTree };

  say(
    ctx,
    `[${currentBranchName(ctx.repo) ?? "HEAD"} ${shortHash(newCommit.hash)}] ${message.split("\n")[0]}`,
    "success",
  );
  if (parents.length > 1) {
    say(ctx, ` Merge made by the 'ort' strategy.`, "muted");
  }
  commitSummaryLines(ctx, oldHeadFiles, newCommit.files);

  emitEvent(ctx, "commit:create", message.split("\n")[0] ?? "Commit created", {
    commit: newCommit.hash,
    branch: currentBranchName(ctx.repo) ?? undefined,
    target: "local",
    paths: diffFileMaps(oldHeadFiles, newCommit.files).map((diff) => diff.path),
  });
  if (wasMerge) {
    emitEvent(ctx, "merge:complete", "Merge completed", {
      commit: newCommit.hash,
      branch: currentBranchName(ctx.repo) ?? undefined,
      target: "graph",
    });
    addActivity(ctx, "merge", `Merged ${merge?.sourceRef} into ${currentBranchName(ctx.repo) ?? "HEAD"}`, {
      branch: currentBranchName(ctx.repo) ?? undefined,
      commit: newCommit.hash,
    });
  } else {
    addActivity(ctx, "commit", `Committed ${shortHash(newCommit.hash)}: ${message.split("\n")[0]}`, {
      branch: currentBranchName(ctx.repo) ?? undefined,
      commit: newCommit.hash,
    });
  }

  ctx.explanation = wasMerge
    ? "A merge commit records two parents: your branch tip and the branch you merged. History now shows where the lines joined."
    : "Committing snapshots the index. The commit hash is derived from the tree, parents, author, timestamp and message — change any of them and the hash changes.";
  return { ok: true };
};

export const log: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const head = headCommitHash(ctx.repo);
  const all = args.has("--all");
  if (!head && !all) {
    return fail(ctx, `fatal: your current branch '${currentBranchName(ctx.repo) ?? "HEAD"}' does not have any commits yet`);
  }

  const oneline = args.has("--oneline");
  const graph = args.has("--graph");
  const stat = args.has("--stat");
  const patch = args.has("-p", "--patch");
  const reverse = args.has("--reverse");
  const limitValue = args.value("-n", "--max-count");
  const limit = limitValue ? Math.max(1, Number(limitValue) || 20) : 40;

  const starts = new Set<string>();
  if (all) {
    for (const branch of Object.values(ctx.repo.branches)) starts.add(branch.commit);
    for (const hash of Object.values(ctx.repo.remoteRefs)) starts.add(hash);
    for (const hash of Object.values(ctx.repo.tags)) starts.add(hash.commit);
  } else if (head) {
    starts.add(head);
  }
  if (starts.size === 0) {
    return fail(ctx, "fatal: your current branch does not have any commits yet");
  }

  let commits = historyFrom(ctx.repo, [...starts], { limit: Math.min(limit, 100) });
  if (reverse) commits = [...commits].reverse();

  if (graph) {
    note(ctx, "Text graph is simplified. Open the visual Commit Graph for full topology.");
  }

  commits.forEach((commitItem, index) => {
    const decorations = refDecorations(ctx.repo, commitItem.hash);
    const decoration = decorations.length > 0 ? ` (${decorations.join(", ")})` : "";
    const prefix = graph ? "* " : "";
    if (oneline) {
      say(ctx, `${prefix}${shortHash(commitItem.hash)}${decoration} ${commitItem.message.split("\n")[0] ?? ""}`);
      return;
    }
    if (index > 0) blank(ctx);
    say(ctx, `${prefix}commit ${commitItem.hash}${decoration}`, "warning", true);
    say(ctx, `Author: ${commitItem.author.name} <${commitItem.author.email}>`);
    say(ctx, `Date:   ${new Date(commitItem.timestamp).toUTCString()}`);
    blank(ctx);
    for (const line of commitItem.message.split("\n")) say(ctx, `    ${line}`);
    if (stat || patch) {
      blank(ctx);
      const parentFiles = commitItem.parents[0]
        ? ctx.repo.commits[commitItem.parents[0]]?.files ?? {}
        : {};
      const diffs = diffFileMaps(parentFiles, commitItem.files);
      if (stat) diffStatLines(diffs).forEach((line) => ctx.lines.push(line));
      if (patch) renderDiffLines(diffs).forEach((line) => ctx.lines.push(line));
    }
  });

  ctx.explanation =
    "git log walks parent pointers backwards from the chosen refs. --oneline compresses each commit to hash and subject.";
  return { ok: true };
};

function commitDetails(ctx: CommandContext, hash: string, options: { stat?: boolean; patch?: boolean; noPatch?: boolean }) {
  const commit = ctx.repo.commits[hash];
  if (!commit) return;
  const decorations = refDecorations(ctx.repo, hash);
  say(ctx, `commit ${commit.hash}${decorations.length ? ` (${decorations.join(", ")})` : ""}`, "warning", true);
  if (commit.parents.length > 1) say(ctx, `Merge: ${commit.parents.map((p) => shortHash(p)).join(" ")}`, "muted");
  say(ctx, `Author: ${commit.author.name} <${commit.author.email}>`);
  say(ctx, `Date:   ${new Date(commit.timestamp).toUTCString()}`);
  blank(ctx);
  for (const line of commit.message.split("\n")) say(ctx, `    ${line}`);
  if (options.noPatch) return;
  const parentFiles = commit.parents[0] ? ctx.repo.commits[commit.parents[0]]?.files ?? {} : {};
  const diffs = diffFileMaps(parentFiles, commit.files);
  blank(ctx);
  if (options.stat) {
    diffStatLines(diffs).forEach((line) => ctx.lines.push(line));
  } else {
    renderDiffLines(diffs).forEach((line) => ctx.lines.push(line));
  }
}

export const show: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const target = args.positionals[0] ?? "HEAD";

  if (target.includes(":")) {
    const [rev, ...rest] = target.split(":");
    const path = rest.join(":");
    const hash = resolveRevision(ctx.repo, rev ?? "HEAD");
    if (!hash) return fail(ctx, `fatal: ambiguous argument '${rev}'`);
    const content = ctx.repo.commits[hash]?.files[path ?? ""];
    if (content === undefined) return fail(ctx, `fatal: path '${path}' does not exist in '${rev}'`);
    say(ctx, content);
    ctx.explanation = "The <rev>:<path> syntax reads a file directly from a commit object without changing the working tree.";
    return { ok: true };
  }

  const hash = resolveRevision(ctx.repo, target);
  if (!hash) {
    return fail(
      ctx,
      `fatal: ambiguous argument '${target}': unknown revision or path not in the working tree.\nUse '--' to separate paths from revisions.`,
    );
  }
  const tag = Object.entries(ctx.repo.tags).find(([, value]) => value.commit === hash && target === value.name);
  if (tag && tag[1].annotated) {
    say(ctx, `tag ${tag[0]}`, "warning", true);
    say(ctx, `Tagger: ${ctx.repo.config.userName} <${ctx.repo.config.userEmail}>`);
    blank(ctx);
    say(ctx, tag[1].message ?? "");
    blank(ctx);
  }
  commitDetails(ctx, hash, {
    stat: args.has("--stat"),
    patch: args.has("-p", "--patch"),
    noPatch: args.has("-s", "--no-patch"),
  });
  ctx.explanation = "git show prints an object's contents. For a commit that means metadata, message, and the diff against its first parent.";
  return { ok: true };
};

function filterDiffs(diffs: FileDiff[], patterns: string[]): FileDiff[] {
  if (patterns.length === 0) return diffs;
  return diffs.filter((diff) => patterns.some((pattern) => isPathMatch(diff.path, pattern)));
}

export const diff: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const staged = args.has("--staged", "--cached");
  const head = headFiles(ctx.repo);
  const base = staged ? head : ctx.repo.index;
  const next = staged ? ctx.repo.index : ctx.repo.workingTree;
  const patterns = args.positionals;
  let diffs = diffFileMaps(base, next).filter((diff) => {
    if (staged) return true;
    // Untracked files are not part of `git diff`.
    return Object.prototype.hasOwnProperty.call(ctx.repo.index, diff.path);
  });
  diffs = filterDiffs(diffs, patterns);

  if (args.has("--quiet")) {
    return { ok: diffs.length === 0, exitCode: diffs.length === 0 ? 0 : 1 };
  }
  if (diffs.length === 0) {
    ctx.explanation = staged
      ? "git diff --staged compares HEAD with the index. Empty output means nothing is staged."
      : "git diff compares the index with the working tree. Empty output means tracked files match the staging area.";
    return { ok: true };
  }

  if (args.has("--name-only")) {
    for (const item of diffs) say(ctx, item.path);
  } else if (args.has("--name-status")) {
    for (const item of diffs) {
      const code = item.before === null ? "A" : item.after === null ? "D" : "M";
      say(ctx, `${code}\t${item.path}`);
    }
  } else if (args.has("--stat")) {
    diffStatLines(diffs).forEach((line) => ctx.lines.push(line));
  } else {
    renderDiffLines(diffs).forEach((line) => ctx.lines.push(line));
  }

  ctx.explanation = staged
    ? "The index differs from HEAD. These changes are exactly what the next commit would record."
    : "The working tree differs from the index. Stage these changes with git add to include them in the next commit.";
  return { ok: true };
};

export const restore: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const patterns = args.positionals;
  if (patterns.length === 0) {
    return fail(ctx, "fatal: you must specify path(s) to restore.");
  }
  const staged = args.has("--staged", "-S");
  const worktree = args.has("--worktree", "-W");
  const sourceRef = args.value("--source", "-s");
  const sourceHash = sourceRef ? resolveRevision(ctx.repo, sourceRef) : headCommitHash(ctx.repo);
  if (sourceRef && !sourceHash) return fail(ctx, `fatal: could not resolve ${sourceRef}`);
  const sourceFiles = sourceHash ? ctx.repo.commits[sourceHash]?.files ?? {} : {};

  const restoreWorktree = worktree || !staged;
  const restoreIndex = staged;
  const paths = expandPaths(ctx.repo, patterns);
  if (paths.length === 0) return fail(ctx, `fatal: pathspec '${patterns[0]}' did not match any files`);

  for (const path of paths) {
    if (restoreIndex) {
      if (sourceRef) {
        if (path in sourceFiles) ctx.repo.index[path] = sourceFiles[path] ?? "";
        else delete ctx.repo.index[path];
      } else if (path in headFiles(ctx.repo)) {
        ctx.repo.index[path] = headFiles(ctx.repo)[path] ?? "";
      } else {
        delete ctx.repo.index[path];
      }
    }
    if (restoreWorktree) {
      const content = sourceRef ? sourceFiles[path] : ctx.repo.index[path];
      if (content === undefined) delete ctx.repo.workingTree[path];
      else ctx.repo.workingTree[path] = content;
    }
  }

  if (restoreIndex) emitEvent(ctx, "file:unstage", "Restored index entries", { paths, target: "index" });
  if (restoreWorktree) emitEvent(ctx, "file:restore", "Restored working tree files", { paths, target: "working" });
  ctx.explanation = staged
    ? "git restore --staged copies entries from HEAD back into the index, unstaging them without touching your files."
    : "git restore copies content from the index into the working tree, discarding uncommitted edits for those paths.";
  return { ok: true };
};

function resetPaths(ctx: CommandContext, paths: string[]) {
  const head = headFiles(ctx.repo);
  for (const path of expandPaths(ctx.repo, paths)) {
    if (path in head) ctx.repo.index[path] = head[path] ?? "";
    else delete ctx.repo.index[path];
  }
  say(ctx, "Unstaged changes after reset:", "muted");
  const status = getStatus(ctx.repo);
  for (const entry of status.unstaged) say(ctx, `${entry.code}\t${entry.path}`);
  emitEvent(ctx, "file:unstage", "Reset index entries", { paths, target: "index" });
}

export const reset: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const soft = args.has("--soft");
  const hard = args.has("--hard");
  const keep = args.has("--keep");
  const mixed = args.has("--mixed") || (!soft && !hard && !keep);
  const head = headCommitHash(ctx.repo);

  let revision = "HEAD";
  let paths: string[] = [];
  if (!soft && !hard && !keep) {
    if (args.positionals.length >= 2) {
      revision = args.positionals[0] ?? "HEAD";
      paths = args.positionals.slice(1);
    } else if (args.positionals.length === 1) {
      const candidate = args.positionals[0] ?? "";
      const knownPath =
        Object.prototype.hasOwnProperty.call(ctx.repo.index, candidate) ||
        Object.prototype.hasOwnProperty.call(ctx.repo.workingTree, candidate);
      const resolved = resolveRevision(ctx.repo, candidate);
      if (candidate === "HEAD" || (resolved && !knownPath)) revision = candidate;
      else paths = [candidate];
    }
  } else {
    revision = args.positionals[0] ?? "HEAD";
  }

  if (paths.length > 0) {
    resetPaths(ctx, paths);
    ctx.explanation =
      "Without --soft/--mixed/--hard, git reset only rewrites index entries. HEAD stays where it is, so this is a safe unstage.";
    return { ok: true };
  }

  const target = resolveRevision(ctx.repo, revision);
  if (!target) {
    return fail(ctx, `fatal: ambiguous argument '${revision}': unknown revision or path not in the working tree.`);
  }
  const targetFiles = ctx.repo.commits[target]?.files ?? {};
  const from = head;

  if (soft) {
    moveHead(ctx.repo, target, `reset: moving to ${revision}`, ctx.now);
    say(ctx, `HEAD is now at ${shortHash(target)} ${ctx.repo.commits[target]?.message.split("\n")[0] ?? ""}`, "warning");
    emitEvent(ctx, "reset:soft", "Soft reset", { commit: target, target: "local" });
  } else if (hard) {
    moveHead(ctx.repo, target, `reset: moving to ${revision}`, ctx.now);
    ctx.repo.index = { ...targetFiles };
    replaceWorkingTree(ctx, targetFiles);
    ctx.repo.conflicts = [];
    ctx.repo.mergeState = null;
    ctx.repo.rebaseState = null;
    say(ctx, `HEAD is now at ${shortHash(target)} ${ctx.repo.commits[target]?.message.split("\n")[0] ?? ""}`, "warning");
    emitEvent(ctx, "reset:hard", "Hard reset", { commit: target, target: "local" });
    addActivity(ctx, "reset", `Hard reset to ${shortHash(target)}`, { commit: target });
    warn(ctx, "warning: --hard discarded staged and working tree changes. The previous HEAD remains in the reflog.");
  } else if (keep) {
    moveHead(ctx.repo, target, `reset: moving to ${revision}`, ctx.now);
    ctx.repo.index = { ...targetFiles };
    say(ctx, `HEAD is now at ${shortHash(target)}`, "warning");
    emitEvent(ctx, "reset:mixed", "Keep reset", { commit: target, target: "local" });
  } else {
    moveHead(ctx.repo, target, `reset: moving to ${revision}`, ctx.now);
    ctx.repo.index = { ...targetFiles };
    say(ctx, `Unstaged changes after reset:`, "muted");
    const status = getStatus(ctx.repo);
    for (const entry of status.unstaged) say(ctx, `${entry.code}\t${entry.path}`);
    emitEvent(ctx, "reset:mixed", "Mixed reset", { commit: target, target: "local" });
    addActivity(ctx, "reset", `Mixed reset to ${shortHash(target)}`, { commit: target });
  }

  if (from && from !== target) {
    ctx.explanation = `${soft ? "Soft" : hard ? "Hard" : "Mixed"} reset moved the branch pointer from ${shortHash(from)} to ${shortHash(target)}. ${soft ? "Index and working tree were left untouched, so the old changes are now staged." : hard ? "Index and working tree now match the target commit." : "The index matches the target; working tree edits remain."}`;
  } else {
    ctx.explanation = "The branch pointer did not move. The index (and for --hard, the working tree) was refreshed from the target commit.";
  }
  return { ok: true };
};

export const rm: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  if (args.positionals.length === 0) return fail(ctx, "fatal: No pathspec was given. Which files should I remove?");
  const cached = args.has("--cached");
  const force = args.has("-f", "--force");
  const paths = expandPaths(ctx.repo, args.positionals);
  if (paths.length === 0) return fail(ctx, `fatal: pathspec '${args.positionals[0]}' did not match any files`);

  const failures: string[] = [];
  for (const path of paths) {
    const tracked = path in ctx.repo.index || path in headFiles(ctx.repo);
    if (!tracked) {
      failures.push(path);
      continue;
    }
    const workingContent = ctx.repo.workingTree[path];
    const indexContent = ctx.repo.index[path];
    if (!cached && !force && workingContent !== undefined && indexContent !== undefined && workingContent !== indexContent) {
      return fail(
        ctx,
        `error: the following file has local modifications:\n\t${path}\n(use --cached to keep the file, or -f to force removal)`,
      );
    }
    delete ctx.repo.index[path];
    if (!cached) delete ctx.repo.workingTree[path];
    say(ctx, `rm '${path}'`);
  }
  if (failures.length > 0) {
    say(ctx, `fatal: pathspec '${failures[0]}' did not match any files`, "error");
    return { ok: false, exitCode: 1 };
  }
  emitEvent(ctx, "file:delete", "Removed files", { paths, target: cached ? "index" : "working" });
  ctx.explanation = cached
    ? "git rm --cached stops tracking the file but leaves it on disk, so it becomes untracked."
    : "git rm deletes the file from the working tree and stages the deletion in one step.";
  return { ok: true };
};

export const mv: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  if (args.positionals.length < 2) return fail(ctx, "fatal: bad rename: expected a source and a destination");
  const source = args.positionals[0] ?? "";
  const destinationRaw = args.positionals[1] ?? "";
  // Exact, case-sensitive lookup for mv.
  const sourcePath =
    source in ctx.repo.workingTree
      ? source
      : source in ctx.repo.index
        ? source
        : expandPaths(ctx.repo, [source])[0];
  if (!sourcePath) return fail(ctx, `fatal: bad source, source=${source}, destination=${destinationRaw}`);
  let destination = destinationRaw;
  if (destination.endsWith("/")) destination = `${destination}${sourcePath.split("/").pop() ?? ""}`;
  if (destination in ctx.repo.workingTree || destination in ctx.repo.index) {
    return fail(ctx, `fatal: destination exists, source=${source}, destination=${destination}`);
  }
  const workingContent = ctx.repo.workingTree[sourcePath];
  const indexContent = ctx.repo.index[sourcePath];
  if (workingContent === undefined && indexContent === undefined) {
    return fail(ctx, `fatal: bad source, source=${source}`);
  }
  if (workingContent !== undefined) {
    ctx.repo.workingTree[destination] = workingContent;
    delete ctx.repo.workingTree[sourcePath];
  }
  if (indexContent !== undefined) {
    ctx.repo.index[destination] = indexContent;
    delete ctx.repo.index[sourcePath];
  }
  ctx.explanation = "git mv is a convenience wrapper around a filesystem move plus staging the deletion and addition.";
  return { ok: true };
};

function parseStashIndex(value: string | undefined): number {
  if (!value) return 0;
  const match = value.match(/^stash@\{(\d+)\}$/) ?? value.match(/^(\d+)$/);
  return match ? Number(match[1]) : 0;
}

function stashFiles(entry: StashEntry) {
  return entry.working;
}

function saveStash(ctx: CommandContext, args: import("../parser").ParsedArgs): HandlerResult {
  const init = requireRepository(ctx);
  if (init) return init;
  const head = headCommitHash(ctx.repo);
  if (!head) return fail(ctx, "fatal: you do not have the initial commit yet");
  const headSnapshot = headFiles(ctx.repo);
  const includeUntracked = args.has("-u", "--include-untracked", "-a", "--all");
  const stagedDiff = diffFileMaps(headSnapshot, ctx.repo.index);
  const workingDiff = diffFileMaps(headSnapshot, ctx.repo.workingTree);
  const untracked = untrackedFiles(ctx.repo);
  const untrackedMap: Record<string, string> = {};
  if (includeUntracked) {
    for (const path of untracked) untrackedMap[path] = ctx.repo.workingTree[path] ?? "";
  }
  if (stagedDiff.length === 0 && workingDiff.length === 0 && (!includeUntracked || untracked.length === 0)) {
    return fail(ctx, "No local changes to save");
  }

  const branch = currentBranchName(ctx.repo) ?? "HEAD";
  const subject = ctx.repo.commits[head]?.message.split("\n")[0] ?? "";
  const message =
    args.value("-m", "--message") ??
    `WIP on ${branch}: ${shortHash(head)} ${subject}`;

  const entry: StashEntry = {
    id: nextId("stash"),
    message,
    createdAt: ctx.now,
    branch,
    baseCommit: head,
    index: { ...ctx.repo.index },
    working: { ...ctx.repo.workingTree },
    untracked: untrackedMap,
  };
  ctx.repo.stashes.unshift(entry);

  ctx.repo.index = { ...headSnapshot };
  const preserved: Record<string, string> = {};
  for (const [path, content] of Object.entries(ctx.repo.workingTree)) {
    if (!(path in headSnapshot) && !(includeUntracked && path in untrackedMap)) preserved[path] = content;
  }
  ctx.repo.workingTree = { ...headSnapshot, ...preserved };
  ctx.repo.conflicts = [];

  success(
    ctx,
    `Saved working directory and index state ${message.startsWith("WIP") ? message : `On ${branch}: ${message}`}`,
  );
  emitEvent(ctx, "stash:save", "Stashed changes", { target: "local" });
  addActivity(ctx, "stash", `Stashed changes on ${branch}`, { branch });
  ctx.explanation =
    "A stash records your index and working tree, then restores both to HEAD so you can switch context. It is stored as a special commit-like entry.";
  return { ok: true };
}

export const stash: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const sub = args.positional(0);
  if (!sub || sub === "push" || sub === "save") {
    return saveStash(ctx, args);
  }
  if (sub === "list") {
    if (ctx.repo.stashes.length === 0) return { ok: true };
    ctx.repo.stashes.forEach((entry, index) => {
      say(ctx, `stash@{${index}}: ${entry.message.startsWith("WIP") || entry.message.startsWith("On ") ? entry.message : `On ${entry.branch}: ${entry.message}`}`);
    });
    ctx.explanation = "Stashes are a stack. stash@{0} is the most recent entry and the first one pop or apply targets.";
    return { ok: true };
  }
  if (sub === "show") {
    const index = parseStashIndex(args.positional(1));
    const entry = ctx.repo.stashes[index];
    if (!entry) return fail(ctx, `fatal: stash@{${index}} is not a valid reference`);
    const base = ctx.repo.commits[entry.baseCommit]?.files ?? {};
    const diffs = diffFileMaps(base, stashFiles(entry));
    if (args.has("-p", "--patch")) renderDiffLines(diffs).forEach((line) => ctx.lines.push(line));
    else {
      diffStatLines(diffs).forEach((line) => ctx.lines.push(line));
    }
    ctx.explanation = "git stash show compares the stash's base commit with its stored working tree.";
    return { ok: true };
  }
  if (sub === "drop") {
    const index = parseStashIndex(args.positional(1));
    const entry = ctx.repo.stashes[index];
    if (!entry) return fail(ctx, `fatal: stash@{${index}} is not a valid reference`);
    ctx.repo.stashes.splice(index, 1);
    say(ctx, `Dropped stash@{${index}} (${shortHash(entry.id)})`, "success");
    emitEvent(ctx, "stash:drop", "Dropped stash", { target: "local" });
    return { ok: true };
  }
  if (sub === "clear") {
    const count = ctx.repo.stashes.length;
    ctx.repo.stashes = [];
    if (count > 0) success(ctx, `Cleared ${count} stash entr${count === 1 ? "y" : "ies"}.`);
    return { ok: true };
  }
  if (sub === "apply" || sub === "pop") {
    const index = parseStashIndex(args.positional(1));
    const entry = ctx.repo.stashes[index];
    if (!entry) return fail(ctx, `fatal: stash@{${index}} is not a valid reference`);
    const base = ctx.repo.commits[entry.baseCommit]?.files ?? {};
    const result = mergeTrees(base, ctx.repo.workingTree, stashFiles(entry), {
      ours: "current",
      theirs: `stash@{${index}}`,
    });
    ctx.repo.workingTree = result.working;
    if (result.conflicts.length > 0) {
      ctx.repo.conflicts = result.conflicts;
      say(ctx, `CONFLICT (content): Merge conflict in ${result.conflicts[0]?.path}`, "error");
      say(ctx, "The stash was kept. Resolve the conflicts, stage the files, then drop the stash when you are done.", "warning");
      emitEvent(ctx, "merge:conflict", "Stash apply produced conflicts", {
        paths: result.conflicts.map((conflict) => conflict.path),
        target: "working",
      });
      return { ok: false, exitCode: 1, explanation: "Stash apply is a three-way merge: base is the stash's original commit, ours is your current tree, theirs is the stashed tree." };
    }
    if (sub === "pop") {
      ctx.repo.stashes.splice(index, 1);
      say(ctx, `Dropped stash@{${index}}`, "muted");
    }
    success(ctx, `Applied stash@{${index}} on ${currentBranchName(ctx.repo) ?? "HEAD"}`);
    emitEvent(ctx, "stash:apply", "Applied stash", { target: "working" });
    addActivity(ctx, "stash", `${sub === "pop" ? "Popped" : "Applied"} stash@{${index}}`, {
      branch: currentBranchName(ctx.repo) ?? undefined,
    });
    ctx.explanation =
      "git stash apply restores the stashed working tree as uncommitted changes. pop also deletes the stash entry; apply keeps it.";
    return { ok: true };
  }
  return fail(ctx, `error: unknown subcommand: ${sub}`);
};

export const clean: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const force = args.has("-f", "--force");
  const dryRun = args.has("-n", "--dry-run");
  const includeIgnored = args.has("-x");
  if (!force && !dryRun) {
    return fail(ctx, "fatal: clean.requireForce defaults to true and neither -i, -n, nor -f given; refusing to clean");
  }
  const targets = new Set(untrackedFiles(ctx.repo));
  if (includeIgnored) {
    for (const path of Object.keys(ctx.repo.workingTree)) {
      if (isIgnored(path, ctx.repo.ignore)) targets.add(path);
    }
  }
  if (targets.size === 0) {
    ctx.explanation = "There are no untracked files to remove.";
    return { ok: true };
  }
  for (const path of [...targets].sort()) {
    say(ctx, `Removing ${path}`, "warning");
    if (!dryRun) delete ctx.repo.workingTree[path];
  }
  if (!dryRun) {
    emitEvent(ctx, "file:delete", "Cleaned untracked files", { paths: [...targets], target: "working" });
  }
  ctx.explanation =
    "git clean deletes untracked files permanently. It is destructive and requires -f as a safety rail.";
  return { ok: true };
};

const CONFIG_KEYS: Record<string, (repo: GitRepository) => string> = {
  "user.name": (repo) => repo.config.userName,
  "user.email": (repo) => repo.config.userEmail,
  "init.defaultbranch": (repo) => repo.config.defaultBranch,
  "pull.rebase": (repo) => String(repo.config.pullRebase),
  "commit.gpgsign": (repo) => String(repo.config.signCommits),
};

export const config: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  if (args.has("--list", "-l")) {
    for (const [key, getter] of Object.entries(CONFIG_KEYS)) {
      say(ctx, `${key}=${getter(ctx.repo)}`);
    }
    for (const [name, command] of Object.entries(ctx.repo.config.aliases)) {
      say(ctx, `alias.${name}=${command}`);
    }
    return { ok: true };
  }

  const key = args.positional(0)?.toLowerCase();
  const value = args.positional(1);
  if (!key) return fail(ctx, "usage: git config [<options>] <name> [<value>]");

  const getter = CONFIG_KEYS[key];
  if (getter) {
    if (value === undefined) {
      say(ctx, getter(ctx.repo));
      return { ok: true };
    }
    if (key === "user.name") ctx.repo.config.userName = value;
    else if (key === "user.email") ctx.repo.config.userEmail = value;
    else if (key === "init.defaultbranch") ctx.repo.config.defaultBranch = value;
    else if (key === "pull.rebase") ctx.repo.config.pullRebase = value === "true";
    else if (key === "commit.gpgsign") ctx.repo.config.signCommits = value === "true";
    ctx.explanation = "Configuration is stored per repository in the simulation. In real Git it can also live in a global or system config file.";
    return { ok: true };
  }

  if (key.startsWith("alias.")) {
    const name = key.slice("alias.".length);
    if (!name) return fail(ctx, "error: key does not contain a section: alias.");
    if (value === undefined) {
      const existing = ctx.repo.config.aliases[name];
      if (existing) say(ctx, existing);
      return { ok: true };
    }
    ctx.repo.config.aliases[name] = value;
    ctx.explanation = `Alias created: git ${name} now expands to "${value}".`;
    return { ok: true };
  }

  return fail(ctx, `error: key does not contain a section: ${key}`);
};

export const branchFlag = argsBranchFlag;
