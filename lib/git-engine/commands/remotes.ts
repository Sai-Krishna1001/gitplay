import { shortHash } from "../hash";
import {
  aheadBehind,
  currentBranchName,
  emptyRepository,
  headCommitHash,
  isAncestor,
  recordReflog,
} from "../repository";
import type {
  DeveloperWorkspace,
  GitCommit,
  GitRepository,
  RemoteRepository,
} from "../types";
import { ParsedArgs } from "../parser";
import { merge, rebase } from "./operations";
import {
  addActivity,
  emitEvent,
  fail,
  note,
  requireRepository,
  say,
  success,
  warn,
  type CommandContext,
  type CommandHandler,
  type HandlerResult,
} from "./shared";

const DEV_COLORS = ["#f5c451", "#f472b6", "#6cb6ff", "#a78bfa", "#3ee0a1"];

function remoteUrl(ctx: CommandContext): string {
  return ctx.remote.url;
}

function findRemoteName(ctx: CommandContext, requested?: string): string | null {
  if (requested) {
    if (ctx.repo.remotes[requested]) return requested;
    if (requested === ctx.remote.name) return requested;
    return null;
  }
  const configured = Object.keys(ctx.repo.remotes);
  if (configured.includes(ctx.remote.name)) return ctx.remote.name;
  if (configured.length > 0) return configured[0] ?? null;
  return ctx.remote.name;
}

function importRemoteObjects(ctx: CommandContext) {
  for (const [hash, commit] of Object.entries(ctx.remote.commits)) {
    if (!ctx.repo.commits[hash]) ctx.repo.commits[hash] = structuredClone(commit);
  }
}

function exportLocalObjects(ctx: CommandContext) {
  for (const [hash, commit] of Object.entries(ctx.repo.commits)) {
    if (!ctx.remote.commits[hash]) ctx.remote.commits[hash] = structuredClone(commit as GitCommit);
  }
}

function copyTagObjects(ctx: CommandContext) {
  for (const [name, tag] of Object.entries(ctx.repo.tags)) {
    if (!ctx.remote.tags[name]) ctx.remote.tags[name] = tag.commit;
  }
}

/* -------------------------------------------------------------------------- */
/*                                   Remote                                   */
/* -------------------------------------------------------------------------- */

export const remote: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const sub = args.positional(0);

  if (!sub) {
    for (const name of Object.keys(ctx.repo.remotes)) say(ctx, name);
    ctx.explanation = "Remotes are named URLs. origin is the conventional name for the repository you cloned from.";
    return { ok: true };
  }

  if (sub === "-v" || sub === "--verbose") {
    for (const [name, config] of Object.entries(ctx.repo.remotes)) {
      say(ctx, `${name}\t${config.url} (fetch)`);
      say(ctx, `${name}\t${config.url} (push)`);
    }
    ctx.explanation = "Fetch and push URLs can differ; most repositories use the same URL for both.";
    return { ok: true };
  }

  if (sub === "add") {
    const name = args.positional(1);
    const url = args.positional(2);
    if (!name || !url) return fail(ctx, "usage: git remote add <name> <url>");
    if (ctx.repo.remotes[name]) return fail(ctx, `error: remote ${name} already exists.`);
    ctx.repo.remotes[name] = { name, url };
    ctx.explanation = "Adding a remote only stores the URL and name. Run git fetch to download its refs and objects.";
    return { ok: true };
  }

  if (sub === "remove" || sub === "rm") {
    const name = args.positional(1);
    if (!name) return fail(ctx, "usage: git remote remove <name>");
    if (!ctx.repo.remotes[name]) return fail(ctx, `error: No such remote: '${name}'`);
    delete ctx.repo.remotes[name];
    for (const key of Object.keys(ctx.repo.remoteRefs)) {
      if (key.startsWith(`${name}/`)) delete ctx.repo.remoteRefs[key];
    }
    for (const branch of Object.values(ctx.repo.branches)) {
      if (branch.upstream?.startsWith(`${name}/`)) delete branch.upstream;
    }
    return { ok: true };
  }

  if (sub === "set-url") {
    const name = args.positional(1);
    const url = args.positional(2);
    if (!name || !url) return fail(ctx, "usage: git remote set-url <name> <newurl>");
    if (!ctx.repo.remotes[name]) return fail(ctx, `error: No such remote '${name}'`);
    ctx.repo.remotes[name] = { name, url };
    return { ok: true };
  }

  if (sub === "get-url") {
    const name = args.positional(1) ?? "origin";
    const config = ctx.repo.remotes[name];
    if (!config) return fail(ctx, `error: No such remote '${name}'`);
    say(ctx, config.url);
    return { ok: true };
  }

  if (sub === "show") {
    const name = args.positional(1) ?? "origin";
    const config = ctx.repo.remotes[name];
    if (!config) return fail(ctx, `error: No such remote '${name}'`);
    say(ctx, `* remote ${name}`, "warning", true);
    say(ctx, `  Fetch URL: ${config.url}`);
    say(ctx, `  Push  URL: ${config.url}`);
    say(ctx, `  HEAD branch: ${ctx.repo.config.defaultBranch}`);
    say(ctx, "  Remote branches:");
    for (const [refName, hash] of Object.entries(ctx.repo.remoteRefs)) {
      if (refName.startsWith(`${name}/`)) {
        const branchName = refName.slice(name.length + 1);
        const tracked = Object.values(ctx.repo.branches).some((branch) => branch.upstream === refName);
        say(ctx, `    ${branchName.padEnd(24)} ${tracked ? "tracked" : "new"} (${shortHash(hash)})`);
      }
    }
    return { ok: true };
  }

  return fail(ctx, `error: Unknown subcommand: ${sub}`);
};

/* -------------------------------------------------------------------------- */
/*                                   Fetch                                    */
/* -------------------------------------------------------------------------- */

interface FetchUpdate {
  branch: string;
  before: string | null;
  after: string;
}

function performFetch(ctx: CommandContext, remoteName: string): FetchUpdate[] {
  importRemoteObjects(ctx);
  const updates: FetchUpdate[] = [];
  for (const [branch, hash] of Object.entries(ctx.remote.branches)) {
    const ref = `${remoteName}/${branch}`;
    const before = ctx.repo.remoteRefs[ref] ?? null;
    if (before !== hash) {
      ctx.repo.remoteRefs[ref] = hash;
      updates.push({ branch, before, after: hash });
    }
  }
  return updates;
}

function printFetch(ctx: CommandContext, updates: FetchUpdate[]) {
  if (updates.length === 0) return;
  say(ctx, `From ${remoteUrl(ctx)}`, "muted");
  for (const update of updates) {
    if (!update.before) {
      say(ctx, ` * [new branch]      ${update.branch.padEnd(20)} -> origin/${update.branch}`, "success");
    } else {
      say(ctx, `   ${shortHash(update.before)}..${shortHash(update.after)}  ${update.branch.padEnd(20)} -> origin/${update.branch}`, "success");
    }
  }
}

export const fetch: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const remoteName = findRemoteName(ctx, args.positional(0) ?? undefined);
  if (!remoteName) {
    return fail(ctx, `fatal: '${args.positional(0)}' does not appear to be a git repository\nfatal: Could not read from remote repository.`);
  }
  const updates = performFetch(ctx, remoteName);
  printFetch(ctx, updates);
  if (updates.length === 0) {
    note(ctx, "Already up to date. No remote-tracking refs changed.");
  }
  emitEvent(ctx, "remote:fetch", "Fetched from remote", { target: "remote" });
  addActivity(ctx, "fetch", `Fetched ${updates.length} update(s) from ${remoteName}`, {
    branch: currentBranchName(ctx.repo) ?? undefined,
  });
  ctx.explanation =
    "Fetch downloads new commits and updates remote-tracking refs like origin/main. It never changes your working tree or local branches.";
  return { ok: true };
};

/* -------------------------------------------------------------------------- */
/*                                    Pull                                    */
/* -------------------------------------------------------------------------- */

export const pull: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const current = currentBranchName(ctx.repo);
  if (!current) return fail(ctx, "fatal: You are not currently on a branch. Please specify which branch you want to merge with.");
  const branch = ctx.repo.branches[current];
  if (!branch) return fail(ctx, `fatal: branch '${current}' not found`);

  const requestedRemote = args.positional(0);
  const requestedBranch = args.positional(1);
  const upstreamRef = branch.upstream;
  const remoteName = requestedRemote ?? (upstreamRef ? upstreamRef.split("/")[0] ?? "origin" : null);
  if (!remoteName) {
    return fail(
      ctx,
      `There is no tracking information for the current branch.\nPlease specify which branch you want to merge with.\nSee git-pull(1) for details.\n\n    git pull <remote> <branch>`,
    );
  }
  const targetBranch = requestedBranch ?? (upstreamRef ? upstreamRef.split("/").slice(1).join("/") : current);
  if (!targetBranch) return fail(ctx, "fatal: couldn't find remote ref");
  if (!ctx.remote.branches[targetBranch]) {
    return fail(ctx, `fatal: couldn't find remote ref ${targetBranch}`);
  }

  const updates = performFetch(ctx, remoteName);
  printFetch(ctx, updates);
  const ref = `${remoteName}/${targetBranch}`;
  if (ctx.repo.remoteRefs[ref] !== ctx.remote.branches[targetBranch]) {
    ctx.repo.remoteRefs[ref] = ctx.remote.branches[targetBranch] as string;
  }

  say(ctx, `From ${remoteUrl(ctx)}`, "muted");
  say(ctx, ` * branch            ${targetBranch.padEnd(18)} -> FETCH_HEAD`, "muted");
  emitEvent(ctx, "remote:pull", "Pulled from remote", { target: "remote" });
  addActivity(ctx, "pull", `Pulled ${remoteName}/${targetBranch}`, { branch: current });

  const useRebase = args.has("--rebase", "-r") || (ctx.repo.config.pullRebase && !args.has("--no-rebase"));
  if (useRebase) {
    const result = rebase(ctx, new ParsedArgs([ref], []));
    if (result.ok) {
      ctx.explanation = "Pull with --rebase fetches, then replays your local commits on top of the remote branch instead of creating a merge commit.";
    }
    return result;
  }
  const result = merge(ctx, new ParsedArgs([ref], []));
  if (result.ok) {
    ctx.explanation =
      "Pull is fetch + merge. Fetch updated origin/main, then the merge integrated those commits into your branch.";
  }
  return result;
};

/* -------------------------------------------------------------------------- */
/*                                    Push                                    */
/* -------------------------------------------------------------------------- */

export const push: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const current = currentBranchName(ctx.repo);
  if (!current) return fail(ctx, "fatal: You are not currently on a branch.");

  const remoteName = findRemoteName(ctx, args.positional(0) ?? undefined);
  if (!remoteName) return fail(ctx, `fatal: '${args.positional(0)}' does not appear to be a git repository`);
  const requestedRef = args.positional(1);
  const requestedTag = requestedRef ? ctx.repo.tags[requestedRef] : undefined;

  if (args.has("--delete", "-d")) {
    const refName = requestedRef;
    if (!refName) return fail(ctx, "error: remote ref name required");
    if (ctx.remote.branches[refName]) {
      delete ctx.remote.branches[refName];
      delete ctx.repo.remoteRefs[`${remoteName}/${refName}`];
      say(ctx, `To ${remoteUrl(ctx)}`, "muted");
      say(ctx, ` - [deleted]         ${refName}`, "warning");
      return { ok: true };
    }
    if (ctx.remote.tags[refName]) {
      delete ctx.remote.tags[refName];
      say(ctx, `To ${remoteUrl(ctx)}`, "muted");
      say(ctx, ` - [deleted]         ${refName}`, "warning");
      return { ok: true };
    }
    return fail(ctx, `error: unable to delete '${refName}': remote ref does not exist`);
  }

  if (requestedRef && requestedTag && !ctx.repo.branches[requestedRef]) {
    if (ctx.remote.tags[requestedRef] === requestedTag.commit) {
      success(ctx, "Everything up-to-date");
      return { ok: true };
    }
    exportLocalObjects(ctx);
    ctx.remote.tags[requestedRef] = requestedTag.commit;
    say(ctx, `To ${remoteUrl(ctx)}`, "muted");
    say(
      ctx,
      ` * [new tag]         ${requestedRef} -> ${requestedRef}`.padEnd(21),
      "success",
    );
    emitEvent(ctx, "remote:push", `Pushed tag ${requestedRef}`, {
      tag: requestedRef,
      commit: requestedTag.commit,
      target: "remote",
    });
    addActivity(ctx, "push", `Pushed tag ${requestedRef} to ${remoteName}`, {
      commit: requestedTag.commit,
    });
    ctx.explanation =
      "Tags are not pushed automatically with branches. Push the tag explicitly, or use git push --tags.";
    return { ok: true };
  }
  const branchName = requestedRef ?? current;
  const branch = ctx.repo.branches[branchName];
  if (!branch) return fail(ctx, `error: src refspec ${branchName} does not match any`);

  const localHash = branch.commit;
  const remoteHash = ctx.remote.branches[branchName] ?? null;
  const force = args.has("-f", "--force");
  const forceWithLease = args.has("--force-with-lease");
  const setUpstream = args.has("-u", "--set-upstream");

  if (remoteHash && !force && !forceWithLease) {
    if (remoteHash === localHash) {
      if (setUpstream) {
        branch.upstream = `${remoteName}/${branchName}`;
        success(ctx, `branch '${branchName}' set up to track '${remoteName}/${branchName}'.`);
      }
      success(ctx, "Everything up-to-date");
      return { ok: true };
    }
    const remoteKnownLocally = Boolean(ctx.repo.commits[remoteHash]);
    const fastForward = remoteKnownLocally && isAncestor(ctx.repo, remoteHash, localHash);
    if (!fastForward) {
      say(ctx, `To ${remoteUrl(ctx)}`, "muted");
      say(ctx, ` ! [rejected]        ${branchName} -> ${branchName} (non-fast-forward)`, "error");
      say(ctx, `error: failed to push some refs to '${remoteUrl(ctx)}'`, "error");
      say(ctx, "hint: Updates were rejected because the tip of your current branch is behind", "muted");
      say(ctx, "hint: its remote counterpart. Integrate the remote changes (e.g.", "muted");
      say(ctx, "hint: 'git pull ...') before pushing again.", "muted");
      note(ctx, "The remote has commits you do not have. Fetch, integrate, resolve any conflicts, then push again.");
      emitEvent(ctx, "remote:reject", "Push rejected", { target: "remote", branch: branchName });
      ctx.explanation =
        "A push is a fast-forward update of the remote ref. If the remote has commits your local branch does not contain, Git refuses to discard them.";
      return { ok: false, exitCode: 1 };
    }
  }

  if (force || forceWithLease) {
    if (forceWithLease) {
      const known = ctx.repo.remoteRefs[`${remoteName}/${branchName}`] ?? null;
      if (known !== remoteHash) {
        return fail(
          ctx,
          " ! [rejected]        (stale info)\nerror: failed to push some refs\nhint: fetch first to see the current remote tip.",
        );
      }
    }
    warn(ctx, `warning: force-pushing ${branchName}; this can rewrite history for collaborators.`);
  }

  exportLocalObjects(ctx);
  ctx.remote.branches[branchName] = localHash;
  ctx.repo.remoteRefs[`${remoteName}/${branchName}`] = localHash;
  if (setUpstream) {
    branch.upstream = `${remoteName}/${branchName}`;
  }
  if (args.has("--tags")) copyTagObjects(ctx);

  say(ctx, `To ${remoteUrl(ctx)}`, "muted");
  const verb = !remoteHash ? " * [new branch]     " : force ? " + " : "   ";
  const range = remoteHash ? `${shortHash(remoteHash)}..${shortHash(localHash)}` : shortHash(localHash);
  say(ctx, `${verb} ${range.padEnd(16)} ${branchName} -> ${branchName}`, "success");
  if (!remoteHash && !setUpstream) {
    note(ctx, `hint: set the upstream with: git push -u ${remoteName} ${branchName}`);
  }
  if (setUpstream) {
    success(ctx, `branch '${branchName}' set up to track '${remoteName}/${branchName}'.`);
  }

  emitEvent(ctx, "remote:push", `Pushed ${branchName}`, {
    branch: branchName,
    commit: localHash,
    target: "remote",
  });
  addActivity(ctx, "push", `Pushed ${branchName} to ${remoteName}`, {
    branch: branchName,
    commit: localHash,
  });
  ctx.explanation =
    "Push transfers your commits to the remote and updates the remote branch ref. Fast-forward-only is the default safety rule.";
  return { ok: true };
};

/* -------------------------------------------------------------------------- */
/*                                   Clone                                    */
/* -------------------------------------------------------------------------- */

export function cloneRepositoryFromRemote(
  remote: RemoteRepository,
  remoteName: string,
  identity: { name: string; email: string },
  now: number,
): GitRepository {
  const repo = emptyRepository(identity, now);
  const defaultBranch = remote.branches.main
    ? "main"
    : Object.keys(remote.branches)[0] ?? "main";
  repo.config.defaultBranch = defaultBranch;
  repo.commits = structuredClone(remote.commits);
  repo.tags = Object.fromEntries(
    Object.entries(remote.tags).flatMap(([tagName, hash]) => {
      const commit = repo.commits[hash];
      return commit ? [[tagName, { name: tagName, commit: hash, annotated: false }]] : [];
    }),
  );
  repo.remotes = {
    [remoteName]: { name: remoteName, url: remote.url },
  };
  repo.remoteRefs = Object.fromEntries(
    Object.entries(remote.branches).map(([branch, hash]) => [`${remoteName}/${branch}`, hash]),
  );
  repo.branches = Object.fromEntries(
    Object.entries(remote.branches).map(([branch, hash]) => [
      branch,
      { name: branch, commit: hash, upstream: `${remoteName}/${branch}` },
    ]),
  );
  const branchName = repo.branches.main ? "main" : Object.keys(repo.branches)[0] ?? "main";
  repo.head = { type: "branch", branch: branchName };
  const files = repo.branches[branchName]?.commit
    ? repo.commits[repo.branches[branchName]?.commit as string]?.files ?? {}
    : {};
  repo.index = { ...files };
  repo.workingTree = { ...files };
  recordReflog(
    repo,
    {
      branch: branchName,
      from: null,
      to: repo.branches[branchName]?.commit ?? null,
      message: `clone: from ${remote.url}`,
    },
    now,
  );
  return repo;
}

function cloneIntoWorkspace(ctx: CommandContext, name: string): DeveloperWorkspace {
  const identity = {
    name: ctx.repo.config.userName,
    email: ctx.repo.config.userEmail,
  };
  const repo = cloneRepositoryFromRemote(ctx.remote, ctx.remote.name, identity, ctx.now);
  const defaultBranch = repo.head.type === "branch" ? repo.head.branch : "main";

  const cloneNumber = ctx.sim.developers.filter((developer) => developer.id.startsWith("clone-")).length + 1;
  const workspace: DeveloperWorkspace = {
    id: `clone-${cloneNumber}`,
    name: `${name} (clone ${cloneNumber})`,
    email: identity.email,
    role: "Clone workspace",
    color: DEV_COLORS[cloneNumber % DEV_COLORS.length] ?? "#3ee0a1",
    avatarSeed: name,
    repo,
  };
  void defaultBranch;
  return workspace;
}

export const clone: CommandHandler = (ctx, args) => {
  const init = requireRepository(ctx);
  if (init) return init;
  const url = args.positional(0);
  if (!url) return fail(ctx, "fatal: You must specify a repository to clone.");
  const directory = args.positional(1);
  const matches =
    url === ctx.remote.url ||
    url === ctx.remote.name ||
    ctx.remote.url.endsWith(url) ||
    url.endsWith(ctx.remote.url);
  if (!matches) {
    return fail(
      ctx,
      `fatal: repository '${url}' does not exist\nhint: In this simulation, clone from ${ctx.remote.url} or '${ctx.remote.name}'.`,
    );
  }
  if (args.has("--depth")) {
    warn(ctx, "warning: shallow clone (--depth) is not simulated; full history is cloned.");
  }
  const name = directory?.split("/").filter(Boolean).pop() ?? ctx.sim.projectName;
  const commitCount = Object.keys(ctx.remote.commits).length;
  const branchCount = Object.keys(ctx.remote.branches).length;

  say(ctx, `Cloning into '${name}'...`, "muted");
  say(ctx, `remote: Enumerating objects: ${commitCount}, done.`, "muted");
  say(ctx, `remote: Counting objects: 100% (${commitCount}/${commitCount}), done.`, "muted");
  say(ctx, `remote: Compressing objects: 100% (${commitCount}/${commitCount}), done.`, "muted");
  say(ctx, `Receiving objects: 100% (${commitCount}/${commitCount}), done.`, "muted");
  say(ctx, `Resolving deltas: 100% (${commitCount}/${commitCount}), done.`, "muted");

  const workspace = cloneIntoWorkspace(ctx, name);
  ctx.sim.developers.push(workspace);
  ctx.sim.activeDeveloperId = workspace.id;
  ctx.sim.activity.unshift({
    id: `activity_clone_${Date.now()}`,
    at: ctx.now,
    developerId: workspace.id,
    developerName: workspace.name,
    type: "clone",
    message: `Cloned ${ctx.remote.url} into ${name}`,
    branch: workspace.repo.head.type === "branch" ? workspace.repo.head.branch : undefined,
    commit: headCommitHash(workspace.repo) ?? undefined,
  });
  success(
    ctx,
    `Cloned ${commitCount} commits and ${branchCount} branches. Active workspace is now ${workspace.name}.`,
  );
  emitEvent(ctx, "remote:fetch", "Cloned remote repository", { target: "local" });
  ctx.explanation =
    "Clone initializes a new local repository, copies the remote object database, creates remote-tracking refs, checks out the default branch, and configures origin.";
  return { ok: true };
};
