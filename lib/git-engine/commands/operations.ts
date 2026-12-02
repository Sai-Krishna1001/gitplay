import { diffFileMaps, diffStatLines } from "../diff";
import { shortHash } from "../hash";
import {
  commitsForRebase,
  createCommit,
  currentBranchName,
  getStatus,
  headCommitHash,
  headFiles,
  isAncestor,
  mergeBase,
  moveHead,
  resolveRevision,
  snapshotRepository,
  restoreSnapshot,
} from "../repository";
import { mergeTrees, unresolvedConflicts } from "../merge";
import type {
  FileMap,
  GitCommit,
  InteractiveRebaseItem,
  RebaseGroup,
  RebaseState,
} from "../types";
import {
  addActivity,
  emitEvent,
  fail,
  firstLine,
  note,
  requireCommit,
  requireRepository,
  say,
  success,
  warn,
  type CommandContext,
  type CommandHandler,
  type HandlerResult,
} from "./shared";

function preservation(currentFiles: FileMap, nextFiles: FileMap, working: FileMap): Record<string, string> {
  const preserved: Record<string, string> = {};
  for (const [path, content] of Object.entries(working)) {
    if (!(path in currentFiles) && !(path in nextFiles)) preserved[path] = content;
  }
  return preserved;
}

function checkoutFiles(ctx: CommandContext, targetFiles: FileMap) {
  const currentFiles = headFiles(ctx.repo);
  const preserved = preservation(currentFiles, targetFiles, ctx.repo.workingTree);
  ctx.repo.index = { ...targetFiles };
  ctx.repo.workingTree = { ...targetFiles, ...preserved };
  ctx.repo.conflicts = [];
}

/* -------------------------------------------------------------------------- */
/*                                    Merge                                   */
/* -------------------------------------------------------------------------- */

function concludeMerge(ctx: CommandContext, state = ctx.repo.mergeState): HandlerResult | null {
  if (!state) return null;
  const unresolved = unresolvedConflicts(state.conflicts);
  if (unresolved.length > 0) {
    return fail(
      ctx,
      "error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, then use 'git add <file>'.\nfatal: Exiting because of an unresolved conflict.",
    );
  }
  const head = headCommitHash(ctx.repo);
  if (!head) return fail(ctx, "fatal: cannot conclude operation without HEAD");
  const parents = state.kind === "merge" && !state.squash ? [head, state.sourceCommit] : [head];
  const message =
    state.kind === "cherry-pick"
      ? state.message
      : state.kind === "revert"
        ? state.message
        : state.message;
  const commit = createCommit(ctx.repo, {
    message,
    files: ctx.repo.index,
    parents,
    timestamp: ctx.now,
  });
  const oldFiles = headFiles(ctx.repo);
  moveHead(ctx.repo, commit.hash, `${state.kind}: ${firstLine(message)}`, ctx.now);
  ctx.repo.index = { ...commit.files };
  ctx.repo.conflicts = [];
  ctx.repo.mergeState = null;
  say(ctx, `[${currentBranchName(ctx.repo) ?? "HEAD"} ${shortHash(commit.hash)}] ${firstLine(message)}`, "success");
  const summary = diffFileMaps(oldFiles, commit.files);
  if (summary.length > 0) {
    const insertions = summary.reduce((total, item) => total + item.additions, 0);
    const deletions = summary.reduce((total, item) => total + item.deletions, 0);
    say(ctx, ` ${summary.length} file${summary.length === 1 ? "" : "s"} changed, ${insertions} insertion${insertions === 1 ? "" : "s"}(+), ${deletions} deletion${deletions === 1 ? "" : "s"}(-)`, "muted");
  }
  emitEvent(ctx, state.kind === "merge" ? "merge:complete" : state.kind === "cherry-pick" ? "cherry-pick:complete" : "commit:revert", `${state.kind} completed`, {
    commit: commit.hash,
    branch: currentBranchName(ctx.repo) ?? undefined,
    target: "graph",
  });
  addActivity(
    ctx,
    state.kind === "merge" ? "merge" : state.kind === "cherry-pick" ? "commit" : "revert",
    `${state.kind === "cherry-pick" ? "Cherry-picked" : state.kind === "revert" ? "Reverted" : "Merged"} ${state.sourceRef}`,
    { branch: currentBranchName(ctx.repo) ?? undefined, commit: commit.hash },
  );
  ctx.explanation =
    state.kind === "merge"
      ? "The merge commit has two parents. All conflicts are resolved and the resulting tree is recorded."
      : "The change has been applied as a new commit on the current branch.";
  return { ok: true };
}

function applyMergeResult(
  ctx: CommandContext,
  sourceRef: string,
  targetHash: string,
  baseHash: string,
  options: { message: string; squash: boolean; original: ReturnType<typeof snapshotRepository> },
): HandlerResult {
  const head = headCommitHash(ctx.repo);
  if (!head) return fail(ctx, "fatal: cannot merge without a HEAD commit");
  const base = ctx.repo.commits[baseHash]?.files ?? {};
  const ours = ctx.repo.commits[head]?.files ?? {};
  const theirs = ctx.repo.commits[targetHash]?.files ?? {};
  const labels = {
    ours: currentBranchName(ctx.repo) ?? "HEAD",
    theirs: sourceRef,
  };
  const result = mergeTrees(base, ours, theirs, labels);

  if (result.conflicts.length > 0) {
    ctx.repo.mergeState = {
      kind: "merge",
      sourceRef,
      sourceCommit: targetHash,
      targetBranch: currentBranchName(ctx.repo) ?? "HEAD",
      baseCommit: baseHash,
      message: options.message,
      conflicts: result.conflicts,
      original: options.original,
      squash: options.squash,
    };
    ctx.repo.conflicts = result.conflicts;
    ctx.repo.index = { ...result.files };
    const preserved = preservation(ours, result.working, ctx.repo.workingTree);
    ctx.repo.workingTree = { ...result.working, ...preserved };
    for (const conflict of result.conflicts) {
      say(ctx, `CONFLICT (content): Merge conflict in ${conflict.path}`, "error");
    }
    say(ctx, "Automatic merge failed; fix conflicts and then commit the result.", "warning");
    note(ctx, "Resolve each file, then stage it with git add. The commit will include the resolved tree.");
    emitEvent(ctx, "merge:conflict", "Merge conflicts detected", {
      paths: result.conflicts.map((conflict) => conflict.path),
      target: "working",
      branch: currentBranchName(ctx.repo) ?? undefined,
    });
    addActivity(ctx, "conflict", `Merge conflict in ${result.conflicts[0]?.path ?? "multiple files"}`, {
      branch: currentBranchName(ctx.repo) ?? undefined,
    });
    ctx.explanation =
      "Both branches changed the same region since their merge base. Git writes conflict markers and pauses the merge until you choose a resolution.";
    return {
      ok: false,
      exitCode: 1,
      explanation: ctx.explanation,
    };
  }

  if (options.squash) {
    ctx.repo.index = { ...result.files };
    const preserved = preservation(ours, result.files, ctx.repo.workingTree);
    ctx.repo.workingTree = { ...result.files, ...preserved };
    say(ctx, "Squash commit -- not updating HEAD", "warning");
    diffStatLines(diffFileMaps(ours, result.files)).forEach((line) => ctx.lines.push(line));
    ctx.explanation =
      "git merge --squash applies the merged tree to the index without creating a commit or moving HEAD. Commit separately.";
    emitEvent(ctx, "merge:start", "Squash merge staged", { target: "index" });
    return { ok: true };
  }

  const commit = createCommit(ctx.repo, {
    message: options.message,
    files: result.files,
    parents: [head, targetHash],
    timestamp: ctx.now,
  });
  moveHead(ctx.repo, commit.hash, `merge ${sourceRef}: ${firstLine(options.message)}`, ctx.now);
  ctx.repo.index = { ...result.files };
  const preserved = preservation(ours, result.files, ctx.repo.workingTree);
  ctx.repo.workingTree = { ...result.files, ...preserved };
  ctx.repo.conflicts = [];
  ctx.repo.mergeState = null;
  say(ctx, `Merge made by the 'ort' strategy.`, "success");
  diffStatLines(diffFileMaps(ours, result.files)).forEach((line) => ctx.lines.push(line));
  emitEvent(ctx, "merge:complete", "Merge completed", {
    commit: commit.hash,
    branch: currentBranchName(ctx.repo) ?? undefined,
    target: "graph",
  });
  addActivity(ctx, "merge", `Merged ${sourceRef} into ${currentBranchName(ctx.repo) ?? "HEAD"}`, {
    branch: currentBranchName(ctx.repo) ?? undefined,
    commit: commit.hash,
  });
  ctx.explanation =
    "A three-way merge compared both branch tips against their merge base. The new merge commit has two parents, preserving both histories.";
  return { ok: true };
}

export const merge: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;

  if (args.has("--abort")) {
    if (!ctx.repo.mergeState) return fail(ctx, "fatal: There is no merge to abort (MERGE_HEAD missing).");
    restoreSnapshot(ctx.repo, ctx.repo.mergeState.original);
    ctx.repo.mergeState = null;
    ctx.repo.conflicts = [];
    say(ctx, "Merge aborted.", "warning");
    ctx.explanation = "Aborting restores HEAD, the index, and the working tree to the snapshot taken before the merge began.";
    return { ok: true };
  }

  if (args.has("--continue")) {
    if (!ctx.repo.mergeState) return fail(ctx, "fatal: There is no merge in progress (MERGE_HEAD missing).");
    return concludeMerge(ctx) ?? { ok: true };
  }

  const head = requireCommit(ctx);
  if (!head) return { ok: false, exitCode: 1 };
  if (ctx.repo.mergeState || ctx.repo.rebaseState) {
    return fail(ctx, "error: Merging is not possible because you have unmerged files.\nhint: Fix them up in the work tree, then use 'git add <file>'.\nfatal: Exiting because of an unresolved conflict.");
  }
  const status = getStatus(ctx.repo);
  if (status.staged.length > 0 || status.unstaged.length > 0) {
    return fail(
      ctx,
      "error: Your local changes would be overwritten by merge.\nPlease commit your changes or stash them before you merge.\nAborting",
    );
  }

  const ref = args.positional(0);
  if (!ref) return fail(ctx, "fatal: No commit specified and merge.defaultToUpstream is not configured.");
  const targetHash = resolveTarget(ctx, ref);
  if (!targetHash) return fail(ctx, `merge: ${ref} - not something we can merge`);

  const headFilesNow = ctx.repo.commits[head]?.files ?? {};
  const targetFiles = ctx.repo.commits[targetHash]?.files ?? {};

  if (targetHash === head || isAncestor(ctx.repo, targetHash, head)) {
    success(ctx, "Already up to date.");
    ctx.explanation = "The target branch is already contained in your current history, so there is nothing to integrate.";
    return { ok: true };
  }

  const baseHash = mergeBase(ctx.repo, head, targetHash) ?? head;
  const canFastForward = isAncestor(ctx.repo, head, targetHash);
  const noFf = args.has("--no-ff");
  const ffOnly = args.has("--ff-only");
  const squash = args.has("--squash");
  const targetName = ref;

  if (canFastForward && !noFf && !squash) {
    const original = snapshotRepository(ctx.repo);
    const preserved = preservation(headFilesNow, targetFiles, ctx.repo.workingTree);
    const from = head;
    moveHead(ctx.repo, targetHash, `merge ${targetName}: Fast-forward`, ctx.now);
    ctx.repo.index = { ...targetFiles };
    ctx.repo.workingTree = { ...targetFiles, ...preserved };
    ctx.repo.conflicts = [];
    ctx.repo.mergeState = null;
    say(ctx, `Updating ${shortHash(from)}..${shortHash(targetHash)}`, "muted");
    say(ctx, "Fast-forward", "success");
    diffStatLines(diffFileMaps(headFilesNow, targetFiles)).forEach((line) => ctx.lines.push(line));
    emitEvent(ctx, "head:move", "Fast-forward merge", {
      commit: targetHash,
      branch: currentBranchName(ctx.repo) ?? undefined,
      target: "graph",
    });
    addActivity(ctx, "merge", `Fast-forwarded ${currentBranchName(ctx.repo) ?? "HEAD"} to ${shortHash(targetHash)}`, {
      branch: currentBranchName(ctx.repo) ?? undefined,
      commit: targetHash,
    });
    void original;
    ctx.explanation =
      "Because HEAD was a direct ancestor of the target, Git only had to move the branch pointer forward. No merge commit is created.";
    return { ok: true };
  }

  if (ffOnly) {
    return fail(ctx, "fatal: Not possible to fast-forward, aborting.");
  }

  const message =
    args.value("-m", "--message") ??
    `Merge branch '${targetName}' into ${currentBranchName(ctx.repo) ?? "HEAD"}`;
  const original = snapshotRepository(ctx.repo);
  say(ctx, `Merge made by the 'ort' strategy.`, "muted");
  emitEvent(ctx, "merge:start", `Merging ${targetName}`, {
    branch: currentBranchName(ctx.repo) ?? undefined,
    target: "graph",
  });
  return applyMergeResult(ctx, targetName, targetHash, baseHash, { message, squash, original });
};

function resolveTarget(ctx: CommandContext, ref: string): string | null {
  return resolveRevision(ctx.repo, ref) ?? ctx.repo.remoteRefs[ref] ?? null;
}

export const mergeBaseCommand: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  if (args.has("--is-ancestor")) {
    const [a, b] = args.positionals;
    if (!a || !b) return fail(ctx, "usage: git merge-base --is-ancestor <commit> <commit>");
    const first = resolveTarget(ctx, a);
    const second = resolveTarget(ctx, b);
    if (!first || !second) return fail(ctx, "fatal: Not a valid object name");
    return { ok: isAncestor(ctx.repo, first, second), exitCode: isAncestor(ctx.repo, first, second) ? 0 : 1 };
  }
  const [a, b] = args.positionals;
  if (!a || !b) return fail(ctx, "usage: git merge-base <commit> <commit>");
  const first = resolveTarget(ctx, a);
  const second = resolveTarget(ctx, b);
  if (!first || !second) return fail(ctx, "fatal: Not a valid object name");
  const base = mergeBase(ctx.repo, first, second);
  if (!base) return { ok: false, exitCode: 1 };
  say(ctx, base);
  ctx.explanation = "The merge base is the best common ancestor of two commits. Three-way merges use it as the reference snapshot.";
  return { ok: true };
};

/* -------------------------------------------------------------------------- */
/*                                   Cherry-pick                              */
/* -------------------------------------------------------------------------- */

export const cherryPick: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;

  if (args.has("--abort")) {
    if (!ctx.repo.mergeState || ctx.repo.mergeState.kind !== "cherry-pick") {
      return fail(ctx, "fatal: no cherry-pick or revert in progress");
    }
    restoreSnapshot(ctx.repo, ctx.repo.mergeState.original);
    ctx.repo.mergeState = null;
    ctx.repo.conflicts = [];
    say(ctx, "Cherry-pick aborted.", "warning");
    return { ok: true };
  }

  if (args.has("--continue")) {
    const state = ctx.repo.mergeState;
    if (!state || state.kind !== "cherry-pick") return fail(ctx, "fatal: no cherry-pick in progress");
    const result = concludeMerge(ctx, state);
    if (!result?.ok) return result ?? { ok: false };
    const remaining = (state.cherryPickCommits ?? []).slice(1);
    if (remaining.length > 0) {
      const next = remaining[0];
      if (next) return replayCherryPick(ctx, next, remaining.slice(1));
    }
    return result;
  }

  const head = requireCommit(ctx);
  if (!head) return { ok: false, exitCode: 1 };
  if (ctx.repo.mergeState || ctx.repo.rebaseState) {
    return fail(ctx, "fatal: A cherry-pick or revert is already in progress");
  }
  const status = getStatus(ctx.repo);
  if (status.staged.length > 0 || status.unstaged.length > 0) {
    return fail(ctx, "error: your local changes would be overwritten by cherry-pick.\nhint: commit your changes or stash them to proceed.\nfatal: cherry-pick failed");
  }
  const refs = args.positionals;
  if (refs.length === 0) return fail(ctx, "fatal: bad revision ''");
  const hashes: string[] = [];
  for (const ref of refs) {
    const hash = resolveTarget(ctx, ref);
    if (!hash) return fail(ctx, `fatal: bad revision '${ref}'`);
    hashes.push(hash);
  }
  return replayCherryPick(ctx, hashes[0] as string, hashes.slice(1));
};

function replayCherryPick(ctx: CommandContext, hash: string, remaining: string[]): HandlerResult {
  const commit = ctx.repo.commits[hash];
  if (!commit) return fail(ctx, `fatal: bad revision '${hash}'`);
  const head = headCommitHash(ctx.repo);
  if (!head) return fail(ctx, "fatal: cannot cherry-pick onto an unborn branch");
  const base = commit.parents[0] ? ctx.repo.commits[commit.parents[0]]?.files ?? {} : {};
  const ours = ctx.repo.commits[head]?.files ?? {};
  const result = mergeTrees(base, ours, commit.files, {
    ours: currentBranchName(ctx.repo) ?? "HEAD",
    theirs: `${shortHash(hash)} (${firstLine(commit.message)})`,
  });

  if (result.conflicts.length > 0) {
    ctx.repo.mergeState = {
      kind: "cherry-pick",
      sourceRef: shortHash(hash),
      sourceCommit: hash,
      targetBranch: currentBranchName(ctx.repo) ?? "HEAD",
      baseCommit: commit.parents[0] ?? "",
      message: commit.message,
      conflicts: result.conflicts,
      original: snapshotRepository(ctx.repo),
      cherryPickCommits: [hash, ...remaining],
    };
    ctx.repo.conflicts = result.conflicts;
    ctx.repo.index = { ...result.files };
    const preserved = preservation(ours, result.working, ctx.repo.workingTree);
    ctx.repo.workingTree = { ...result.working, ...preserved };
    for (const conflict of result.conflicts) {
      say(ctx, `CONFLICT (content): Merge conflict in ${conflict.path}`, "error");
    }
    say(ctx, "error: could not apply " + shortHash(hash) + "... " + firstLine(commit.message), "error");
    note(ctx, "Resolve the conflicts, stage the files, then run 'git cherry-pick --continue'.");
    emitEvent(ctx, "merge:conflict", "Cherry-pick conflict", {
      paths: result.conflicts.map((conflict) => conflict.path),
      target: "working",
    });
    addActivity(ctx, "conflict", `Cherry-pick conflict from ${shortHash(hash)}`, {
      branch: currentBranchName(ctx.repo) ?? undefined,
    });
    return { ok: false, exitCode: 1, explanation: "Cherry-pick replays the change introduced by a commit onto the current branch. Conflicts happen when that change no longer applies cleanly." };
  }

  const newCommit = createCommit(ctx.repo, {
    message: commit.message,
    files: result.files,
    parents: [head],
    author: commit.author,
    timestamp: ctx.now,
  });
  moveHead(ctx.repo, newCommit.hash, `cherry-pick: ${firstLine(commit.message)}`, ctx.now);
  ctx.repo.index = { ...result.files };
  const preserved = preservation(ours, result.files, ctx.repo.workingTree);
  ctx.repo.workingTree = { ...result.files, ...preserved };
  success(ctx, `[${currentBranchName(ctx.repo) ?? "HEAD"} ${shortHash(newCommit.hash)}] ${firstLine(commit.message)}`);
  emitEvent(ctx, "cherry-pick:complete", `Cherry-picked ${shortHash(hash)}`, {
    commit: newCommit.hash,
    target: "graph",
  });
  addActivity(ctx, "commit", `Cherry-picked ${shortHash(hash)}: ${firstLine(commit.message)}`, {
    branch: currentBranchName(ctx.repo) ?? undefined,
    commit: newCommit.hash,
  });
  if (remaining.length > 0) {
    const next = remaining[0];
    if (next) return replayCherryPick(ctx, next, remaining.slice(1));
  }
  ctx.explanation =
    "Cherry-pick computes the diff from the chosen commit's parent, applies it here, and records a new commit with a new hash. The original commit is untouched.";
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/*                                   Rebase                                   */
/* -------------------------------------------------------------------------- */

function buildGroups(
  ctx: CommandContext,
  hashes: string[],
  plan?: InteractiveRebaseItem[],
): RebaseGroup[] {
  if (!plan) {
    return hashes.flatMap((hash) => {
      const commit = ctx.repo.commits[hash];
      if (!commit) return [];
      return [{ commits: [hash], messages: [commit.message], author: commit.author }];
    });
  }

  const groups: RebaseGroup[] = [];
  let current: RebaseGroup | null = null;
  for (const item of plan) {
    const commit = ctx.repo.commits[item.hash];
    if (!commit) continue;
    if (item.action === "drop") continue;
    if (item.action === "squash" && current) {
      current.commits.push(item.hash);
      current.messages.push(commit.message);
      continue;
    }
    if (current) groups.push(current);
    current = {
      commits: [item.hash],
      messages: [commit.message],
      author: commit.author,
    };
  }
  if (current) groups.push(current);

  for (const group of groups) {
    if (group.messages.length > 1) {
      const [subject, ...body] = group.messages;
      group.messages = [`${subject}\n\n${body.join("\n\n")}`];
    }
  }
  return groups;
}

function combinedMessage(messages: string[]): string {
  if (messages.length === 0) return "Rebased commit";
  if (messages.length === 1) return messages[0] ?? "Rebased commit";
  return messages.join("\n\n");
}

function applyCommitGroup(
  ctx: CommandContext,
  group: RebaseGroup,
  startFiles: FileMap,
  isSquash: boolean,
): {
  files: FileMap | null;
  conflict?: { conflicts: ReturnType<typeof mergeTrees>["conflicts"]; files: FileMap; working: FileMap; nextIndex: number };
} {
  let files = startFiles;
  for (let index = 0; index < group.commits.length; index += 1) {
    const hash = group.commits[index];
    const commit = hash ? ctx.repo.commits[hash] : null;
    if (!commit) continue;
    const base = commit.parents[0] ? ctx.repo.commits[commit.parents[0]]?.files ?? {} : {};
    const result = mergeTrees(base, files, commit.files, {
      ours: "rebased HEAD",
      theirs: `${shortHash(commit.hash)} (${firstLine(commit.message)})`,
    });
    if (result.conflicts.length > 0) {
      return {
        files: null,
        conflict: { conflicts: result.conflicts, files: result.files, working: result.working, nextIndex: index + 1 },
      };
    }
    files = result.files;
  }
  return { files };
}

function finishRebase(ctx: CommandContext, state: RebaseState, branch: string | null) {
  ctx.repo.rebaseState = null;
  ctx.repo.conflicts = [];
  ctx.repo.mergeState = null;
  const label = branch ?? "HEAD";
  success(ctx, `Successfully rebased and updated refs/heads/${label}.`);
  emitEvent(ctx, "rebase:complete", "Rebase completed", {
    branch: branch ?? undefined,
    target: "graph",
  });
  addActivity(ctx, "rebase", `Rebased ${label} onto ${state.upstreamRef}`, {
    branch: branch ?? undefined,
  });
  ctx.explanation =
    "Rebase copied each commit onto the new base, producing new hashes. The original commits are still recoverable from the reflog.";
  void state;
  return { ok: true as const };
}

function runGroups(ctx: CommandContext, state: RebaseState): HandlerResult {
  const branch = currentBranchName(ctx.repo);
  const groups = state.groups ?? [];
  let groupIndex = state.groupIndex ?? 0;

  while (groupIndex < groups.length) {
    const group = groups[groupIndex];
    if (!group) break;
    const startFiles = headFiles(ctx.repo);
    const applied = applyCommitGroup(ctx, group, startFiles, group.commits.length > 1);
    if (!applied.files) {
      const conflict = applied.conflict;
      if (!conflict) break;
      const pending = {
        commits: group.commits,
        messages: group.messages,
        author: group.author,
        nextIndex: conflict.nextIndex,
        files: conflict.files,
      };
      state.pendingGroup = pending;
      state.groupIndex = groupIndex;
      state.currentCommit = group.commits[conflict.nextIndex - 1] ?? null;
      state.remaining = groups.slice(groupIndex).flatMap((entry) => entry.commits);
      ctx.repo.conflicts = conflict.conflicts;
      ctx.repo.index = { ...conflict.files };
      const preserved = preservation(startFiles, conflict.working, ctx.repo.workingTree);
      ctx.repo.workingTree = { ...conflict.working, ...preserved };
      for (const item of conflict.conflicts) {
        say(ctx, `CONFLICT (content): Merge conflict in ${item.path}`, "error");
      }
      say(ctx, "error: could not apply " + shortHash(state.currentCommit ?? "") + "... " + firstLine(group.messages[0] ?? ""), "error");
      note(ctx, "Resolve the conflicts, stage them with git add, then run 'git rebase --continue'.");
      emitEvent(ctx, "merge:conflict", "Rebase conflict", {
        paths: conflict.conflicts.map((item) => item.path),
        target: "working",
        branch: branch ?? undefined,
      });
      addActivity(ctx, "conflict", `Rebase conflict on ${branch ?? "HEAD"}`, {
        branch: branch ?? undefined,
      });
      return {
        ok: false,
        exitCode: 1,
        explanation:
          "Rebase applies commits one at a time. This commit no longer applies cleanly to the new base, so Git paused and wrote conflict markers.",
      };
    }

    const isSquash = group.commits.length > 1;
    const newCommit = createCommit(ctx.repo, {
      message: combinedMessage(group.messages),
      files: applied.files,
      parents: headCommitHash(ctx.repo) ? [headCommitHash(ctx.repo) as string] : [],
      author: group.author,
      timestamp: ctx.now + groupIndex * 1000,
    });
    moveHead(ctx.repo, newCommit.hash, `rebase: ${firstLine(combinedMessage(group.messages))}`, ctx.now);
    ctx.repo.index = { ...applied.files };
    const preserved = preservation(startFiles, applied.files, ctx.repo.workingTree);
    ctx.repo.workingTree = { ...applied.files, ...preserved };
    ctx.repo.conflicts = [];
    state.completedHashes.push(newCommit.hash);
    state.pendingGroup = null;
    state.currentCommit = null;
    groupIndex += 1;
    state.groupIndex = groupIndex;
    state.remaining = groups.slice(groupIndex).flatMap((entry) => entry.commits);
    emitEvent(ctx, "rebase:step", `Replayed commit onto ${state.upstreamRef}`, {
      commit: newCommit.hash,
      branch: branch ?? undefined,
      target: "graph",
    });
    if (isSquash) {
      note(ctx, `Squashed ${group.commits.length} commits into ${shortHash(newCommit.hash)}.`);
    }
  }

  return finishRebase(ctx, state, branch);
}

function startRebase(
  ctx: CommandContext,
  ref: string,
  options: { interactive?: boolean; plan?: InteractiveRebaseItem[]; onto?: string },
): HandlerResult {
  const head = requireCommit(ctx);
  if (!head) return { ok: false, exitCode: 1 };
  if (ctx.repo.mergeState || ctx.repo.rebaseState) {
    return fail(ctx, "fatal: It seems that there is already a rebase-merge directory. Remove it to continue, or use --abort.");
  }
  const status = getStatus(ctx.repo);
  if (status.staged.length > 0 || status.unstaged.length > 0) {
    return fail(
      ctx,
      "error: cannot rebase: You have unstaged changes.\nPlease commit or stash them.\nAborting",
    );
  }
  const upstreamHash = resolveTarget(ctx, ref);
  if (!upstreamHash) return fail(ctx, `fatal: invalid upstream '${ref}'`);
  if (!options.interactive && (head === upstreamHash || isAncestor(ctx.repo, upstreamHash, head))) {
    success(ctx, "Current branch is up to date.");
    ctx.explanation = "The upstream is already an ancestor of HEAD, so there is nothing to replay.";
    return { ok: true };
  }
  const hashes = commitsForRebase(ctx.repo, upstreamHash);
  if (hashes.length === 0) {
    success(ctx, "Current branch is up to date.");
    return { ok: true };
  }

  if (options.interactive && !options.plan) {
    return {
      ok: true,
      interactive: {
        kind: "rebase",
        upstreamRef: ref,
        upstreamCommit: upstreamHash,
        items: hashes.map((hash) => ({
          hash,
          message: firstLine(ctx.repo.commits[hash]?.message ?? ""),
          action: "pick",
        })),
      },
      explanation: "Interactive rebase builds a todo list of commits. Review and reorder the plan before Git replays it.",
    };
  }

  const groups = buildGroups(ctx, hashes, options.plan);
  if (groups.length === 0) {
    success(ctx, "Nothing to do: all commits were dropped.");
    return { ok: true };
  }

  const original = snapshotRepository(ctx.repo);
  const branch = currentBranchName(ctx.repo);
  const state: RebaseState = {
    upstreamRef: ref,
    upstreamCommit: upstreamHash,
    originalHead: head,
    originalBranch: branch ?? "HEAD",
    todo: groups.flatMap((group) => group.commits),
    currentCommit: null,
    remaining: groups.flatMap((group) => group.commits),
    original,
    completedHashes: [],
    startedAt: ctx.now,
    groups,
    groupIndex: 0,
    pendingGroup: null,
  };
  ctx.repo.rebaseState = state;

  const upstreamFiles = ctx.repo.commits[upstreamHash]?.files ?? {};
  const preserved = preservation(headFiles(ctx.repo), upstreamFiles, ctx.repo.workingTree);
  if (branch) {
    ctx.repo.branches[branch] = { ...ctx.repo.branches[branch], name: branch, commit: upstreamHash };
  } else {
    ctx.repo.head = { type: "detached", commit: upstreamHash };
  }
  ctx.repo.index = { ...upstreamFiles };
  ctx.repo.workingTree = { ...upstreamFiles, ...preserved };
  ctx.repo.conflicts = [];
  emitEvent(ctx, "rebase:start", `Rebasing onto ${ref}`, {
    branch: branch ?? undefined,
    target: "graph",
  });
  say(ctx, `Rebasing (1/${groups.length})`, "muted");
  return runGroups(ctx, state);
}

export const rebase: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;

  if (args.has("--abort")) {
    if (!ctx.repo.rebaseState) return fail(ctx, "fatal: No rebase in progress?");
    const state = ctx.repo.rebaseState;
    restoreSnapshot(ctx.repo, state.original);
    ctx.repo.rebaseState = null;
    ctx.repo.conflicts = [];
    ctx.repo.mergeState = null;
    say(ctx, "Rebase aborted; branch restored to its original position.", "warning");
    ctx.explanation = "The pre-rebase snapshot is restored exactly: HEAD, branches, index and working tree.";
    return { ok: true };
  }

  if (args.has("--continue")) {
    const state = ctx.repo.rebaseState;
    if (!state) return fail(ctx, "fatal: No rebase in progress?");
    if (state.pendingGroup) {
      if (unresolvedConflicts(state.pendingGroup ? ctx.repo.conflicts : []).length > 0) {
        return fail(
          ctx,
          "error: you must edit all merge conflicts and then mark them as resolved using git add",
        );
      }
      const group = state.pendingGroup;
      let files = ctx.repo.index;
      for (let index = group.nextIndex; index < group.commits.length; index += 1) {
        const hash = group.commits[index];
        const commit = hash ? ctx.repo.commits[hash] : null;
        if (!commit) continue;
        const base = commit.parents[0] ? ctx.repo.commits[commit.parents[0]]?.files ?? {} : {};
        const result = mergeTrees(base, files, commit.files, {
          ours: "rebased HEAD",
          theirs: shortHash(commit.hash),
        });
        if (result.conflicts.length > 0) {
          state.pendingGroup = {
            ...group,
            nextIndex: index + 1,
            files: result.files,
          };
          state.currentCommit = commit.hash;
          ctx.repo.conflicts = result.conflicts;
          ctx.repo.index = { ...result.files };
          const preserved = preservation(files, result.working, ctx.repo.workingTree);
          ctx.repo.workingTree = { ...result.working, ...preserved };
          for (const item of result.conflicts) {
            say(ctx, `CONFLICT (content): Merge conflict in ${item.path}`, "error");
          }
          return { ok: false, exitCode: 1, explanation: "Another commit in the group conflicts. Resolve it and continue again." };
        }
        files = result.files;
      }
      const newCommit = createCommit(ctx.repo, {
        message: combinedMessage(group.messages),
        files,
        parents: headCommitHash(ctx.repo) ? [headCommitHash(ctx.repo) as string] : [],
        author: group.author,
        timestamp: ctx.now,
      });
      const startFiles = headFiles(ctx.repo);
      moveHead(ctx.repo, newCommit.hash, `rebase: ${firstLine(combinedMessage(group.messages))}`, ctx.now);
      ctx.repo.index = { ...files };
      const preserved = preservation(startFiles, files, ctx.repo.workingTree);
      ctx.repo.workingTree = { ...files, ...preserved };
      ctx.repo.conflicts = [];
      state.pendingGroup = null;
      state.currentCommit = null;
      state.completedHashes.push(newCommit.hash);
      state.groupIndex = (state.groupIndex ?? 0) + 1;
      state.remaining = (state.groups ?? []).slice(state.groupIndex).flatMap((entry) => entry.commits);
      success(ctx, `[${currentBranchName(ctx.repo) ?? "HEAD"} ${shortHash(newCommit.hash)}] ${firstLine(combinedMessage(group.messages))}`);
      return runGroups(ctx, state);
    }
    if (unresolvedConflicts(ctx.repo.conflicts).length > 0) {
      return fail(ctx, "error: you must edit all merge conflicts and then mark them as resolved using git add");
    }
    return runGroups(ctx, state);
  }

  if (args.has("--skip")) {
    const state = ctx.repo.rebaseState;
    if (!state) return fail(ctx, "fatal: No rebase in progress?");
    if (state.pendingGroup) {
      const group = state.pendingGroup;
      const nextIndex = group.nextIndex;
      ctx.repo.conflicts = [];
      if (nextIndex >= group.commits.length) {
        state.pendingGroup = null;
        state.groupIndex = (state.groupIndex ?? 0) + 1;
        const upstream = state.upstreamCommit;
        const upstreamFiles = ctx.repo.commits[upstream]?.files ?? {};
        // Rebuild from the last successfully created commit.
        const head = headCommitHash(ctx.repo);
        const files = head ? ctx.repo.commits[head]?.files ?? {} : upstreamFiles;
        ctx.repo.index = { ...files };
        ctx.repo.workingTree = { ...files };
      } else {
        state.pendingGroup = { ...group, nextIndex };
        const head = headCommitHash(ctx.repo);
        const files = head ? ctx.repo.commits[head]?.files ?? {} : {};
        ctx.repo.index = { ...files };
        ctx.repo.workingTree = { ...files };
      }
    } else {
      state.groupIndex = (state.groupIndex ?? 0) + 1;
    }
    say(ctx, "Skipped the current commit.", "warning");
    return runGroups(ctx, state);
  }

  const interactive = args.has("-i", "--interactive");
  const onto = args.value("--onto");
  const upstream = args.positional(0) ?? "main";
  if (onto) {
    return fail(ctx, "error: --onto is not supported in the simulated rebase. Use 'git rebase <base>'.");
  }
  return startRebase(ctx, upstream, {
    interactive,
    plan: ctx.meta.interactivePlan as InteractiveRebaseItem[] | undefined,
  });
};

/* -------------------------------------------------------------------------- */
/*                                    Revert                                  */
/* -------------------------------------------------------------------------- */

export const revert: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;

  if (args.has("--abort")) {
    if (!ctx.repo.mergeState || ctx.repo.mergeState.kind !== "revert") {
      return fail(ctx, "fatal: no cherry-pick or revert in progress");
    }
    restoreSnapshot(ctx.repo, ctx.repo.mergeState.original);
    ctx.repo.mergeState = null;
    ctx.repo.conflicts = [];
    say(ctx, "Revert aborted.", "warning");
    return { ok: true };
  }

  if (args.has("--continue")) {
    const state = ctx.repo.mergeState;
    if (!state || state.kind !== "revert") return fail(ctx, "fatal: no revert in progress");
    return concludeMerge(ctx, state) ?? { ok: true };
  }

  const head = requireCommit(ctx);
  if (!head) return { ok: false, exitCode: 1 };
  const ref = args.positional(0);
  if (!ref) return fail(ctx, "fatal: bad revision ''");
  const target = resolveTarget(ctx, ref);
  if (!target) return fail(ctx, `fatal: bad revision '${ref}'`);
  const commit = ctx.repo.commits[target];
  if (!commit) return fail(ctx, `fatal: bad revision '${ref}'`);
  const parentFiles = commit.parents[0] ? ctx.repo.commits[commit.parents[0]]?.files ?? {} : {};
  const ours = ctx.repo.commits[head]?.files ?? {};
  const result = mergeTrees(commit.files, ours, parentFiles, {
    ours: currentBranchName(ctx.repo) ?? "HEAD",
    theirs: `revert of ${shortHash(target)}`,
  });
  const message =
    args.value("-m", "--message") ??
    (args.has("--no-edit")
      ? `Revert "${firstLine(commit.message)}"\n\nThis reverts commit ${commit.hash}.`
      : `Revert "${firstLine(commit.message)}"\n\nThis reverts commit ${commit.hash}.`);

  if (result.conflicts.length > 0) {
    ctx.repo.mergeState = {
      kind: "revert",
      sourceRef: shortHash(target),
      sourceCommit: target,
      targetBranch: currentBranchName(ctx.repo) ?? "HEAD",
      baseCommit: commit.parents[0] ?? "",
      message,
      conflicts: result.conflicts,
      original: snapshotRepository(ctx.repo),
    };
    ctx.repo.conflicts = result.conflicts;
    ctx.repo.index = { ...result.files };
    const preserved = preservation(ours, result.working, ctx.repo.workingTree);
    ctx.repo.workingTree = { ...result.working, ...preserved };
    for (const conflict of result.conflicts) {
      say(ctx, `CONFLICT (content): Merge conflict in ${conflict.path}`, "error");
    }
    note(ctx, "Resolve the conflicts, stage them, then run 'git revert --continue'.");
    return { ok: false, exitCode: 1, explanation: "Revert applies the inverse diff. Later changes can make that inverse conflict." };
  }

  const newCommit = createCommit(ctx.repo, {
    message,
    files: result.files,
    parents: [head],
    timestamp: ctx.now,
  });
  moveHead(ctx.repo, newCommit.hash, `revert: ${firstLine(message)}`, ctx.now);
  ctx.repo.index = { ...result.files };
  const preserved = preservation(ours, result.files, ctx.repo.workingTree);
  ctx.repo.workingTree = { ...result.files, ...preserved };
  success(ctx, `[${currentBranchName(ctx.repo) ?? "HEAD"} ${shortHash(newCommit.hash)}] ${firstLine(message)}`);
  emitEvent(ctx, "commit:revert", `Reverted ${shortHash(target)}`, {
    commit: newCommit.hash,
    target: "graph",
  });
  addActivity(ctx, "revert", `Reverted ${shortHash(target)}`, {
    branch: currentBranchName(ctx.repo) ?? undefined,
    commit: newCommit.hash,
  });
  ctx.explanation =
    "A revert creates a new commit that undoes the selected commit's diff. Because history is appended, it is safe for shared branches.";
  return { ok: true };
};

/* -------------------------------------------------------------------------- */
/*                                    Bisect                                  */
/* -------------------------------------------------------------------------- */

function linearCandidates(ctx: CommandContext, good: string[], bad: string[]): GitCommit[] {
  if (bad.length === 0) return [];
  const badHash = bad[0];
  if (!badHash) return [];
  const goodSet = new Set(good);
  const candidates: GitCommit[] = [];
  let cursor: string | null = badHash;
  while (cursor && !goodSet.has(cursor)) {
    const entry: GitCommit | undefined = ctx.repo.commits[cursor];
    if (!entry) break;
    candidates.push(entry);
    cursor = entry.parents[0] ?? null;
  }
  return candidates;
}

function advanceBisect(ctx: CommandContext) {
  const state = ctx.repo.bisectState;
  if (!state) return;
  const candidates = linearCandidates(ctx, state.good, state.bad);
  if (candidates.length <= 1) {
    state.current = candidates[0]?.hash ?? state.bad[0] ?? null;
    if (state.current) {
      success(ctx, `${state.current} is the first bad commit`);
      const commit = ctx.repo.commits[state.current];
      if (commit) say(ctx, `    ${firstLine(commit.message)}`, "muted");
    }
    return;
  }
  const middle = candidates[Math.floor(candidates.length / 2)];
  if (!middle) return;
  state.current = middle.hash;
  state.steps += 1;
  const steps = Math.ceil(Math.log2(candidates.length));
  const files = middle.files;
  const preserved = preservation(headFiles(ctx.repo), files, ctx.repo.workingTree);
  ctx.repo.head = { type: "detached", commit: middle.hash };
  ctx.repo.index = { ...files };
  ctx.repo.workingTree = { ...files, ...preserved };
  ctx.repo.conflicts = [];
  say(ctx, `Bisecting: ${candidates.length - 1} revisions left to test after this (roughly ${steps} steps)`);
  say(ctx, `[${shortHash(middle.hash)}] ${firstLine(middle.message)}`, "warning");
  emitEvent(ctx, "bisect:step", `Bisect testing ${shortHash(middle.hash)}`, {
    commit: middle.hash,
    target: "graph",
  });
}

export const bisect: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const action = args.positional(0);
  if (action === "reset") {
    if (!ctx.repo.bisectState) return fail(ctx, "fatal: no bisect in progress");
    const state = ctx.repo.bisectState;
    ctx.repo.head = state.originalHead;
    if (state.originalBranch && ctx.repo.branches[state.originalBranch]) {
      ctx.repo.head = { type: "branch", branch: state.originalBranch };
      const files = ctx.repo.branches[state.originalBranch]?.commit
        ? ctx.repo.commits[ctx.repo.branches[state.originalBranch]?.commit as string]?.files ?? {}
        : {};
      ctx.repo.index = { ...files };
      ctx.repo.workingTree = { ...files };
    }
    ctx.repo.bisectState = null;
    success(ctx, "Bisect reset. HEAD restored.");
    return { ok: true };
  }

  if (!action || action === "start") {
    const originalBranch = currentBranchName(ctx.repo);
    ctx.repo.bisectState = {
      originalHead: { ...ctx.repo.head },
      originalBranch,
      good: [],
      bad: [],
      current: null,
      steps: 0,
    };
    success(ctx, "Bisect session started. Mark commits with 'git bisect bad' and 'git bisect good <commit>'.");
    if (args.positionals[1]) {
      const bad = resolveTarget(ctx, args.positionals[1]);
      if (bad) ctx.repo.bisectState.bad.push(bad);
    }
    if (args.positionals[2]) {
      const good = resolveTarget(ctx, args.positionals[2]);
      if (good) ctx.repo.bisectState.good.push(good);
    }
    if (ctx.repo.bisectState.good.length && ctx.repo.bisectState.bad.length) advanceBisect(ctx);
    return { ok: true };
  }

  const state = ctx.repo.bisectState;
  if (!state) return fail(ctx, "fatal: no bisect in progress. Run 'git bisect start' first.");

  if (action === "bad" || action === "good" || action === "skip") {
    const target = args.positionals[1] ? resolveTarget(ctx, args.positionals[1]) : state.current ?? headCommitHash(ctx.repo);
    if (!target) return fail(ctx, "fatal: bad revision");
    if (action === "bad") state.bad = [target];
    else if (action === "good") state.good.push(target);
    else {
      state.good.push(target);
    }
    advanceBisect(ctx);
    return { ok: true };
  }

  return fail(ctx, `error: unknown bisect subcommand: ${action}`);
};

export { concludeMerge, checkoutFiles };
