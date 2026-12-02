import { shortHash } from "../hash";
import {
  aheadBehind,
  branchList,
  createCommit,
  currentBranchName,
  headCommitHash,
  isAncestor,
  recordReflog,
  resolveRevision,
  switchToBranch,
  detachAtCommit,
} from "../repository";
import type { FileMap } from "../types";
import {
  addActivity,
  emitEvent,
  fail,
  requireCommit,
  requireRepository,
  say,
  success,
  warn,
  type CommandContext,
  type CommandHandler,
  type HandlerResult,
} from "./shared";

const INVALID_BRANCH = /[\s~^:?*[\\]|\.\.|@\{|\/\/|^\/|\/$|\.$|^\.|\.lock$/;

function validateBranchName(ctx: CommandContext, name: string): HandlerResult | null {
  if (!name || INVALID_BRANCH.test(name) || name === "HEAD") {
    return fail(ctx, `fatal: '${name}' is not a valid branch name`);
  }
  return null;
}

function createBranch(
  ctx: CommandContext,
  name: string,
  start?: string,
  force = false,
): HandlerResult | null {
  const invalid = validateBranchName(ctx, name);
  if (invalid) return invalid;
  const exists = Boolean(ctx.repo.branches[name]);
  if (exists && !force) return fail(ctx, `fatal: a branch named '${name}' already exists`);
  let base = headCommitHash(ctx.repo);
  if (start) {
    base = resolveRevision(ctx.repo, start);
    if (!base) return fail(ctx, `fatal: not a valid object name: '${start}'`);
  }
  if (!base) return fail(ctx, "fatal: not a valid object name: 'HEAD'");
  ctx.repo.branches[name] = {
    name,
    commit: base,
    upstream: exists ? ctx.repo.branches[name]?.upstream : undefined,
  };
  emitEvent(ctx, "branch:create", `Created branch ${name}`, {
    branch: name,
    commit: base,
    target: "graph",
  });
  addActivity(ctx, "branch", `Created branch ${name} at ${shortHash(base)}`, {
    branch: name,
    commit: base,
  });
  return null;
}

function verboseBranchLine(ctx: CommandContext, name: string): string {
  const branch = ctx.repo.branches[name];
  if (!branch) return name;
  const head = ctx.repo.remoteRefs[branch.upstream ?? ""] ?? null;
  const counts = aheadBehind(ctx.repo, branch.commit, head);
  const tracking = branch.upstream
    ? `[${branch.upstream}${counts.ahead ? `: ahead ${counts.ahead}` : ""}${counts.behind ? `${counts.ahead ? "," : ":"} behind ${counts.behind}` : ""}] `
    : "";
  const subject = ctx.repo.commits[branch.commit]?.message.split("\n")[0] ?? "";
  return `${name.padEnd(22)} ${shortHash(branch.commit)} ${tracking}${subject}`;
}

export const branch: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const current = currentBranchName(ctx.repo);

  if (args.has("--show-current")) {
    if (current) say(ctx, current);
    return { ok: true };
  }

  const deleteMode = args.has("-d", "--delete");
  const forceDelete = args.has("-D");
  const renameMode = args.has("-m", "-M");
  const listRemotes = args.has("-r", "--remotes");
  const all = args.has("-a", "--all");
  const verbose = args.has("-v", "-vv");

  if (deleteMode || forceDelete) {
    const names = args.positionals;
    if (names.length === 0) return fail(ctx, "fatal: branch name required");
    for (const name of names) {
      if (name === current) {
        return fail(ctx, `error: Cannot delete branch '${name}' checked out at '/home/${ctx.developer.id}/shop'`);
      }
      const target = ctx.repo.branches[name];
      if (!target) return fail(ctx, `error: branch '${name}' not found`);
      const head = headCommitHash(ctx.repo);
      const merged = head ? isAncestor(ctx.repo, target.commit, head) : false;
      if (!forceDelete && !merged) {
        return fail(
          ctx,
          `error: The branch '${name}' is not fully merged.\nIf you are sure you want to delete it, run 'git branch -D ${name}'.`,
        );
      }
      delete ctx.repo.branches[name];
      say(ctx, `Deleted branch ${name} (was ${shortHash(target.commit)}).`, "success");
      emitEvent(ctx, "branch:delete", `Deleted branch ${name}`, { branch: name, target: "graph" });
      addActivity(ctx, "branch", `Deleted branch ${name}`, { branch: name });
    }
    ctx.explanation = forceDelete
      ? "git branch -D deletes the ref immediately, even if the commits are not merged. The commits stay in the object database and reflog until garbage collection."
      : "git branch -d only deletes a branch whose commits are already reachable from HEAD, protecting unmerged work.";
    return { ok: true };
  }

  if (renameMode) {
    const names = args.positionals;
    const force = args.has("-M");
    let oldName: string;
    let newName: string;
    if (names.length === 1) {
      oldName = current ?? "";
      newName = names[0] ?? "";
    } else {
      oldName = names[0] ?? "";
      newName = names[1] ?? "";
    }
    if (!oldName) return fail(ctx, "fatal: no branch to rename");
    const old = ctx.repo.branches[oldName];
    if (!old) return fail(ctx, `error: refname refs/heads/${oldName} not found`);
    if (ctx.repo.branches[newName] && !force) {
      return fail(ctx, `fatal: a branch named '${newName}' already exists`);
    }
    delete ctx.repo.branches[oldName];
    ctx.repo.branches[newName] = { ...old, name: newName };
    if (current === oldName) ctx.repo.head = { type: "branch", branch: newName };
    if (ctx.repo.previousBranch === oldName) ctx.repo.previousBranch = newName;
    success(ctx, `Renamed branch '${oldName}' to '${newName}'.`);
    return { ok: true };
  }

  const createName = args.positionals[0];
  const listMode = args.has("--list") || args.has("-l") || !createName;

  if (!listMode && createName) {
    const start = args.positionals[1];
    const result = createBranch(ctx, createName, start);
    if (result) return result;
    if (verbose) say(ctx, `Created branch ${createName} at ${shortHash(ctx.repo.branches[createName]?.commit)}`);
    ctx.explanation =
      "Creating a branch only writes a new ref pointing at a commit. It does not copy files or duplicate history.";
    return { ok: true };
  }

  const mergedFilter = args.has("--merged") ? resolveRevision(ctx.repo, args.value("--merged") ?? "HEAD") : undefined;
  const noMergedFilter = args.has("--no-merged") ? resolveRevision(ctx.repo, args.value("--no-merged") ?? "HEAD") : undefined;
  const matches = (name: string) => {
    const target = ctx.repo.branches[name];
    if (!target) return false;
    if (mergedFilter && !isAncestor(ctx.repo, target.commit, mergedFilter)) return false;
    if (noMergedFilter && isAncestor(ctx.repo, target.commit, noMergedFilter)) return false;
    return true;
  };

  if (!listRemotes) {
    for (const item of branchList(ctx.repo)) {
      if (!matches(item.name)) continue;
      const marker = item.name === current ? "*" : " ";
      if (verbose) say(ctx, `${marker} ${verboseBranchLine(ctx, item.name)}`);
      else say(ctx, `${marker} ${item.name}`, item.name === current ? "success" : "default");
    }
  } else if (!all) {
    for (const [name, hash] of Object.entries(ctx.repo.remoteRefs).sort()) {
      if (verbose) {
        const subject = ctx.repo.commits[hash]?.message.split("\n")[0] ?? "";
        say(ctx, `  ${name.padEnd(26)} ${shortHash(hash)} ${subject}`);
      } else {
        say(ctx, `  ${name}`);
      }
    }
  }

  if (all) {
    for (const [name, hash] of Object.entries(ctx.repo.remoteRefs).sort()) {
      if (verbose) {
        const subject = ctx.repo.commits[hash]?.message.split("\n")[0] ?? "";
        say(ctx, `  remotes/${name.padEnd(20)} ${shortHash(hash)} ${subject}`);
      } else {
        say(ctx, `  remotes/${name}`);
      }
    }
  }

  ctx.explanation =
    "Branches are movable pointers to commits. HEAD records which branch is checked out, and the asterisk marks it.";
  return { ok: true };
};

function switchOutput(ctx: CommandContext, name: string, isNew: boolean) {
  success(ctx, isNew ? `Switched to a new branch '${name}'` : `Switched to branch '${name}'`);
  const branch = ctx.repo.branches[name];
  if (branch?.upstream) {
    say(ctx, `Your branch is up to date with '${branch.upstream}'.`, "muted");
  }
}

export const switchCommand: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const force = args.has("-f", "--force", "--discard-changes");
  const create = args.value("-c", "--create");
  const forceCreate = args.value("-C", "--force-create");
  const detachValue = args.value("--detach");

  if (detachValue !== undefined) {
    // --detach may be a boolean flag with the ref as the positional argument.
    const ref = args.has("--detach") && args.positionals.length > 0 ? args.positionals[0] : detachValue || "HEAD";
    const hash = resolveRevision(ctx.repo, ref);
    if (!hash) return fail(ctx, `fatal: invalid reference: ${ref}`);
    const result = detachAtCommit(ctx.repo, hash, { force, now: ctx.now });
    if (!result.ok) return fail(ctx, result.message ?? "fatal: cannot detach HEAD");
    warn(ctx, "Note: switching to a detached HEAD state.");
    say(ctx, `HEAD is now at ${shortHash(hash)} ${ctx.repo.commits[hash]?.message.split("\n")[0] ?? ""}`);
    ctx.explanation =
      "Detached HEAD means HEAD points directly at a commit, not a branch. New commits will not advance any branch until you create one.";
    emitEvent(ctx, "head:move", "Detached HEAD", { commit: hash, target: "graph" });
    return { ok: true };
  }

  const name = args.positionals[0] ?? create ?? forceCreate;
  if (!name) return fail(ctx, "fatal: missing branch or commit argument");

  const targetName = name === "-" ? ctx.repo.previousBranch : name;
  if (!targetName) return fail(ctx, "fatal: no previous branch to switch to");

  if (create || forceCreate) {
    const isForce = Boolean(forceCreate);
    const newName = create ?? forceCreate ?? "";
    const start = args.positionals[0] && args.positionals[0] !== newName ? args.positionals[0] : undefined;
    const previous = currentBranchName(ctx.repo);
    const created = createBranch(ctx, newName, start, isForce);
    if (created) return created;
    if (previous) ctx.repo.previousBranch = previous;
    const result = switchToBranch(ctx.repo, newName, { force, now: ctx.now });
    if (!result.ok) return fail(ctx, result.message ?? "fatal: cannot switch");
    switchOutput(ctx, newName, true);
    emitEvent(ctx, "branch:switch", `Switched to ${newName}`, {
      branch: newName,
      target: "graph",
    });
    addActivity(ctx, "branch", `Created and switched to ${newName}`, { branch: newName });
    ctx.explanation =
      "git switch -c creates the ref at the current commit and immediately updates HEAD, the index, and the working tree.";
    return { ok: true };
  }

  if (!ctx.repo.branches[targetName]) {
    const hash = resolveRevision(ctx.repo, targetName);
    if (hash) {
      return fail(
        ctx,
        `fatal: a branch is expected, got commit '${targetName}'.\nIf you want to detach HEAD at this commit, use: git switch --detach ${targetName}`,
      );
    }
    const candidates = Object.keys(ctx.repo.branches).filter((branchName) =>
      branchName.startsWith(targetName),
    );
    if (candidates.length === 1) {
      return fail(ctx, `fatal: invalid reference: ${targetName}\nhint: did you mean '${candidates[0]}'?`);
    }
    return fail(ctx, `fatal: invalid reference: ${targetName}`);
  }

  const previous = currentBranchName(ctx.repo);
  const result = switchToBranch(ctx.repo, targetName, { force, now: ctx.now });
  if (!result.ok) return fail(ctx, result.message ?? "fatal: cannot switch");
  if (previous && previous !== targetName) ctx.repo.previousBranch = previous;
  switchOutput(ctx, targetName, false);
  emitEvent(ctx, "branch:switch", `Switched to ${targetName}`, {
    branch: targetName,
    target: "graph",
  });
  addActivity(ctx, "branch", `Switched to ${targetName}`, { branch: targetName });
  ctx.explanation =
    "Switching branches updates HEAD, the index, and tracked working tree files to the target commit. Untracked files are preserved.";
  return { ok: true };
};

export const checkout: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const force = args.has("-f", "--force");
  const createName = args.value("-b");
  const forceCreateName = args.value("-B");

  if (createName || forceCreateName) {
    const name = createName ?? forceCreateName ?? "";
    const start = args.positionals[0];
    const previous = currentBranchName(ctx.repo);
    const created = createBranch(ctx, name, start, Boolean(forceCreateName));
    if (created) return created;
    const result = switchToBranch(ctx.repo, name, { force, now: ctx.now });
    if (!result.ok) return fail(ctx, result.message ?? "fatal: cannot checkout");
    if (previous) ctx.repo.previousBranch = previous;
    switchOutput(ctx, name, true);
    emitEvent(ctx, "branch:switch", `Switched to ${name}`, { branch: name, target: "graph" });
    return { ok: true };
  }

  const separatorIndex = args.raw.indexOf("--");
  if (separatorIndex >= 0) {
    const before = args.raw.slice(0, separatorIndex);
    const paths = args.raw.slice(separatorIndex + 1);
    const ref = before.find((token) => !token.startsWith("-"));
    const source = ref ? resolveRevision(ctx.repo, ref) : null;
    const sourceFiles: FileMap = source ? ctx.repo.commits[source]?.files ?? {} : {};
    if (paths.length === 0) return fail(ctx, "fatal: you must specify path(s) to restore");
    for (const path of paths) {
      if (ref) {
        if (path in sourceFiles) {
          ctx.repo.index[path] = sourceFiles[path] ?? "";
          ctx.repo.workingTree[path] = sourceFiles[path] ?? "";
        } else {
          delete ctx.repo.index[path];
          delete ctx.repo.workingTree[path];
        }
      } else {
        const content = ctx.repo.index[path];
        if (content !== undefined) ctx.repo.workingTree[path] = content;
      }
    }
    emitEvent(ctx, "file:restore", "Checked out paths", { paths, target: "working" });
    ctx.explanation = ref
      ? `Checked out ${paths.length} path(s) from ${shortHash(source)}. Both the index and working tree now match that commit.`
      : "git checkout -- <path> copies the index version into the working tree, discarding unstaged edits.";
    return { ok: true };
  }

  const name = args.positionals[0];
  if (!name) return fail(ctx, "fatal: missing branch or commit argument");

  if (name === "-") {
    const previous = ctx.repo.previousBranch;
    if (!previous) return fail(ctx, "fatal: no previous branch");
    const result = switchToBranch(ctx.repo, previous, { force, now: ctx.now });
    if (!result.ok) return fail(ctx, result.message ?? "fatal: cannot checkout");
    switchOutput(ctx, previous, false);
    return { ok: true };
  }

  if (ctx.repo.branches[name]) {
    const previous = currentBranchName(ctx.repo);
    const result = switchToBranch(ctx.repo, name, { force, now: ctx.now });
    if (!result.ok) return fail(ctx, result.message ?? "fatal: cannot checkout");
    if (previous && previous !== name) ctx.repo.previousBranch = previous;
    switchOutput(ctx, name, false);
    emitEvent(ctx, "branch:switch", `Switched to ${name}`, { branch: name, target: "graph" });
    addActivity(ctx, "branch", `Switched to ${name}`, { branch: name });
    ctx.explanation = "git checkout is the older, overloaded command; git switch is its focused branch-switching counterpart.";
    return { ok: true };
  }

  const hash = resolveRevision(ctx.repo, name);
  if (hash) {
    const result = detachAtCommit(ctx.repo, hash, { force, now: ctx.now });
    if (!result.ok) return fail(ctx, result.message ?? "fatal: cannot checkout");
    warn(ctx, "Note: switching to 'detached HEAD' state.");
    say(ctx, `HEAD is now at ${shortHash(hash)} ${ctx.repo.commits[hash]?.message.split("\n")[0] ?? ""}`);
    ctx.explanation =
      "Checking out a raw commit detaches HEAD. You can inspect history and commit, but you must create a branch to keep new work attached.";
    emitEvent(ctx, "head:move", "Detached HEAD", { commit: hash, target: "graph" });
    return { ok: true };
  }

  // Fall back to path restore if the token names a working tree/index path.
  if (name in ctx.repo.index || name in ctx.repo.workingTree) {
    const content = ctx.repo.index[name];
    if (content === undefined) delete ctx.repo.workingTree[name];
    else ctx.repo.workingTree[name] = content;
    ctx.explanation = "Checked the index version into the working tree for this path.";
    return { ok: true };
  }

  return fail(ctx, `error: pathspec '${name}' did not match any file(s) known to git`);
};

export const tag: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const deleteMode = args.has("-d", "--delete");
  const annotated = args.has("-a", "--annotate") || Boolean(args.value("-m", "--message"));
  const force = args.has("-f", "--force");
  const showAnnotations = args.has("-n");

  if (deleteMode) {
    const name = args.positionals[0];
    if (!name) return fail(ctx, "fatal: tag name required");
    const existing = ctx.repo.tags[name];
    if (!existing) return fail(ctx, `error: tag '${name}' not found.`);
    delete ctx.repo.tags[name];
    success(ctx, `Deleted tag '${name}' (was ${shortHash(existing.commit)})`);
    return { ok: true };
  }

  const name = args.positionals[0];
  if (!name || args.has("-l", "--list") || args.has("--list")) {
    const pattern = args.has("-l", "--list") ? args.positionals[0] : undefined;
    const names = Object.keys(ctx.repo.tags)
      .filter((tagName) => !pattern || tagName.includes(pattern))
      .sort();
    if (names.length === 0) return { ok: true };
    for (const tagName of names) {
      const item = ctx.repo.tags[tagName];
      if (!item) continue;
      if (showAnnotations) {
        const first = item.message?.split("\n")[0] ?? "";
        say(ctx, `${tagName.padEnd(20)} ${first}`);
      } else {
        say(ctx, tagName);
      }
    }
    ctx.explanation = "Tags are static refs. Unlike branches, they do not move when new commits are created.";
    return { ok: true };
  }

  const revision = args.positionals[1] ?? "HEAD";
  const hash = resolveRevision(ctx.repo, revision);
  if (!hash) return fail(ctx, `fatal: Failed to resolve '${revision}' as a valid ref.`);
  if (ctx.repo.tags[name] && !force) {
    return fail(ctx, `fatal: tag '${name}' already exists`);
  }
  const message = args.value("-m", "--message");
  if (annotated && !message) {
    return fail(ctx, "fatal: no tag message? Use -m \"message\" for an annotated tag.");
  }
  ctx.repo.tags[name] = {
    name,
    commit: hash,
    annotated,
    message: annotated ? message : undefined,
  };
  success(ctx, annotated ? `Created annotated tag ${name} at ${shortHash(hash)}` : `Tagged ${shortHash(hash)} as ${name}`);
  emitEvent(ctx, "tag:create", `Created tag ${name}`, { commit: hash, target: "graph" });
  ctx.explanation = annotated
    ? "Annotated tags are full objects with a tagger, date and message. They are preferred for releases."
    : "A lightweight tag is just a ref pointing at a commit. It carries no extra metadata.";
  return { ok: true };
};
