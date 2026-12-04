import { commitHash, hashString, shortHash, treeHash } from "./hash";
import type {
  Branch,
  Conflict,
  ConflictResolution,
  FileMap,
  GitCommit,
  GitIdentity,
  GitRepository,
  HeadState,
  OperationSnapshot,
  ReflogEntry,
  StatusEntry,
  StatusSummary,
} from "./types";

let idCounter = 0;
export function nextId(prefix = "id"): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}`;
}

export function emptyRepository(identity: GitIdentity, now = Date.now()): GitRepository {
  return {
    id: nextId("repo"),
    initialized: true,
    config: {
      userName: identity.name,
      userEmail: identity.email,
      defaultBranch: "main",
      aliases: {},
      pullRebase: false,
      signCommits: false,
    },
    head: { type: "branch", branch: "main" },
    previousBranch: undefined,
    branches: {},
    commits: {},
    tags: {},
    index: {},
    workingTree: {},
    ignore: [".env", ".env.*", "node_modules/", "dist/", ".DS_Store", "*.log"],
    remotes: {},
    remoteRefs: {},
    stashes: [],
    reflog: [],
    conflicts: [],
    mergeState: null,
    rebaseState: null,
    bisectState: null,
    createdAt: now,
    commandCount: 0,
  };
}

export function headCommitHash(repo: GitRepository): string | null {
  if (repo.head.type === "detached") return repo.head.commit;
  return repo.branches[repo.head.branch]?.commit ?? null;
}

export function currentBranchName(repo: GitRepository): string | null {
  return repo.head.type === "branch" ? repo.head.branch : null;
}

export function headCommit(repo: GitRepository): GitCommit | null {
  const hash = headCommitHash(repo);
  return hash ? repo.commits[hash] ?? null : null;
}

export function headFiles(repo: GitRepository): FileMap {
  return headCommit(repo)?.files ?? {};
}

export function branchList(repo: GitRepository): Branch[] {
  return Object.values(repo.branches).sort((a, b) => a.name.localeCompare(b.name));
}

export function createCommit(
  repo: GitRepository,
  input: {
    message: string;
    files: FileMap;
    parents: string[];
    author?: GitIdentity;
    timestamp?: number;
  },
): GitCommit {
  const author = input.author ?? {
    name: repo.config.userName,
    email: repo.config.userEmail,
  };
  const timestamp = input.timestamp ?? Date.now();
  const tree = treeHash(input.files);
  const hash = commitHash({
    tree,
    parents: input.parents,
    message: input.message,
    author,
    timestamp,
  });
  const commit: GitCommit = {
    hash,
    message: input.message,
    author,
    committer: author,
    timestamp,
    parents: input.parents,
    files: { ...input.files },
    tree,
  };
  repo.commits[hash] = commit;
  return commit;
}

export function recordReflog(
  repo: GitRepository,
  input: { branch: string; from: string | null; to: string | null; message: string },
  now = Date.now(),
) {
  const entry: ReflogEntry = {
    id: nextId("reflog"),
    at: now,
    branch: input.branch,
    from: input.from,
    to: input.to,
    message: input.message,
  };
  repo.reflog.unshift(entry);
  if (repo.reflog.length > 250) repo.reflog.length = 250;
}

/** Move HEAD (and its branch pointer) to a commit, recording the reflog. */
export function moveHead(
  repo: GitRepository,
  target: string,
  message: string,
  now = Date.now(),
) {
  const from = headCommitHash(repo);
  if (repo.head.type === "branch") {
    const branch = repo.branches[repo.head.branch];
    if (branch) branch.commit = target;
    recordReflog(repo, { branch: repo.head.branch, from, to: target, message }, now);
  } else {
    repo.head = { type: "detached", commit: target };
    recordReflog(repo, { branch: "HEAD", from, to: target, message }, now);
  }
}

export function resolveRevision(repo: GitRepository, revision: string): string | null {
  if (!revision) return null;
  let rev = revision.trim();

  if (rev === "@") rev = "HEAD";

  // HEAD~n / HEAD^ / HEAD^2
  const tilde = rev.match(/^(.*?)(~+)(\d*)$/);
  if (tilde) {
    const base = resolveRevision(repo, tilde[1] || "HEAD");
    const count = Number(tilde[3] || tilde[2].length || 1);
    let current = base;
    for (let i = 0; i < count && current; i += 1) {
      const commit = repo.commits[current];
      current = commit?.parents[0] ?? null;
    }
    return current;
  }

  const caret = rev.match(/^(.*?)\^(\d*)$/);
  if (caret) {
    const base = resolveRevision(repo, caret[1] || "HEAD");
    if (!base) return null;
    const parentIndex = caret[2] ? Number(caret[2]) - 1 : 0;
    return repo.commits[base]?.parents[parentIndex] ?? null;
  }

  if (rev === "HEAD") return headCommitHash(repo);

  // HEAD@{n} / main@{n} — reflog entry lookup, newest first.
  const reflogRef = rev.match(/^(.*?)@\{(\d+)\}$/);
  if (reflogRef) {
    const base = reflogRef[1] || "HEAD";
    const index = Number(reflogRef[2]);
    const entries =
      base === "HEAD"
        ? repo.reflog
        : repo.reflog.filter((entry) => entry.branch === base);
    const entry = entries[index];
    return entry?.to ?? null;
  }

  if (rev in repo.branches) return repo.branches[rev]?.commit ?? null;
  if (rev in repo.tags) return repo.tags[rev]?.commit ?? null;
  if (rev in repo.remoteRefs) return repo.remoteRefs[rev] ?? null;
  if (rev.startsWith("refs/heads/")) {
    const name = rev.slice("refs/heads/".length);
    return repo.branches[name]?.commit ?? null;
  }
  if (rev.startsWith("refs/remotes/")) {
    return repo.remoteRefs[rev.slice("refs/remotes/".length)] ?? null;
  }
  if (rev.startsWith("refs/tags/")) {
    return repo.tags[rev.slice("refs/tags/".length)]?.commit ?? null;
  }
  if (/^[0-9a-f]{4,40}$/i.test(rev)) {
    const lower = rev.toLowerCase();
    const exact = repo.commits[lower];
    if (exact) return exact.hash;
    const matches = Object.keys(repo.commits).filter((hash) => hash.startsWith(lower));
    if (matches.length === 1) return matches[0] ?? null;
  }
  return null;
}

export function reachableFrom(repo: GitRepository, start: string | null): Set<string> {
  const seen = new Set<string>();
  if (!start) return seen;
  const queue = [start];
  while (queue.length > 0) {
    const hash = queue.pop();
    if (!hash || seen.has(hash)) continue;
    const commit = repo.commits[hash];
    if (!commit) continue;
    seen.add(hash);
    for (const parent of commit.parents) queue.push(parent);
  }
  return seen;
}

export function isAncestor(repo: GitRepository, ancestor: string, descendant: string): boolean {
  if (ancestor === descendant) return true;
  return reachableFrom(repo, descendant).has(ancestor);
}

export function mergeBase(
  repo: GitRepository,
  a: string,
  b: string,
): string | null {
  if (!repo.commits[a] || !repo.commits[b]) return null;
  const ancestorsA = reachableFrom(repo, a);
  // Breadth-first from b so we find the closest common ancestor first.
  const queue: string[] = [b];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const hash = queue.shift();
    if (!hash || seen.has(hash)) continue;
    seen.add(hash);
    if (ancestorsA.has(hash)) return hash;
    const commit = repo.commits[hash];
    if (commit) queue.push(...commit.parents);
  }
  return null;
}

export function aheadBehind(repo: GitRepository, local: string | null, remote: string | null) {
  if (!local || !remote) return { ahead: 0, behind: 0 };
  const localSet = reachableFrom(repo, local);
  const remoteSet = reachableFrom(repo, remote);
  let ahead = 0;
  let behind = 0;
  for (const hash of localSet) if (!remoteSet.has(hash)) ahead += 1;
  for (const hash of remoteSet) if (!localSet.has(hash)) behind += 1;
  return { ahead, behind };
}

export function upstreamStatus(repo: GitRepository): {
  upstream?: string;
  ahead: number;
  behind: number;
} {
  const branch = currentBranchName(repo);
  if (!branch) return { ahead: 0, behind: 0 };
  const upstream = repo.branches[branch]?.upstream;
  if (!upstream) return { ahead: 0, behind: 0 };
  const remoteHash = repo.remoteRefs[upstream] ?? null;
  const { ahead, behind } = aheadBehind(repo, headCommitHash(repo), remoteHash);
  return { upstream, ahead, behind };
}

function entryFor(code: StatusEntry["code"]): string {
  switch (code) {
    case "A":
      return "new file";
    case "D":
      return "deleted";
    case "R":
      return "renamed";
    case "U":
      return "unmerged";
    default:
      return "modified";
  }
}

function diffFileMaps(base: FileMap, next: FileMap): StatusEntry[] {
  const paths = new Set([...Object.keys(base), ...Object.keys(next)]);
  const entries: StatusEntry[] = [];
  for (const path of [...paths].sort()) {
    const before = base[path];
    const after = next[path];
    if (before === undefined && after !== undefined) {
      entries.push({ path, code: "A", label: entryFor("A") });
    } else if (before !== undefined && after === undefined) {
      entries.push({ path, code: "D", label: entryFor("D") });
    } else if (before !== after) {
      entries.push({ path, code: "M", label: entryFor("M") });
    }
  }
  return entries;
}

export function globToRegExp(glob: string): RegExp {
  let pattern = glob.trim();
  if (pattern.endsWith("/")) pattern = `${pattern}**`;
  let source = "";
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i];
    if (char === "*") {
      if (pattern[i + 1] === "*") {
        i += 1;
        if (pattern[i + 1] === "/") {
          i += 1;
          source += "(?:.*/)?";
        } else {
          source += ".*";
        }
      } else {
        source += "[^/]*";
      }
    } else if (char === "?") {
      source += "[^/]";
    } else if ("\\^$+?.()|{}[]".includes(char ?? "")) {
      source += `\\${char}`;
    } else {
      source += char;
    }
  }
  return new RegExp(`^${source}$`);
}

export function isIgnored(path: string, patterns: string[]): boolean {
  let ignored = false;
  for (const raw of patterns) {
    const pattern = raw.trim();
    if (!pattern || pattern.startsWith("#")) continue;
    const negated = pattern.startsWith("!");
    const effective = negated ? pattern.slice(1) : pattern;
    const normalized = effective.replace(/^\//, "").replace(/\/$/, "");
    const candidates = normalized.includes("/")
      ? [path]
      : [path, ...path.split("/").map((_, index, all) => all.slice(index + 1).join("/"))];
    const matches = candidates.some((candidate) => globToRegExp(normalized).test(candidate));
    if (matches) ignored = !negated;
  }
  return ignored;
}

export function getStatus(repo: GitRepository): StatusSummary {
  const commit = headCommit(repo);
  const current = currentBranchName(repo);
  const branch = current ? repo.branches[current] : undefined;
  const status = upstreamStatus(repo);
  const staged = diffFileMaps(commit?.files ?? {}, repo.index);
  const trackedPaths = new Set(Object.keys(repo.index));
  const unstaged: StatusEntry[] = [];
  const untracked: string[] = [];

  for (const path of [...trackedPaths].sort()) {
    const stagedContent = repo.index[path];
    const workingContent = repo.workingTree[path];
    if (workingContent === undefined) {
      unstaged.push({ path, code: "D", label: entryFor("D") });
    } else if (workingContent !== stagedContent) {
      unstaged.push({ path, code: "M", label: entryFor("M") });
    }
  }

  for (const path of Object.keys(repo.workingTree).sort()) {
    if (trackedPaths.has(path)) continue;
    if (isIgnored(path, repo.ignore)) continue;
    if (repo.conflicts.some((conflict) => conflict.path === path && !conflict.resolved)) continue;
    untracked.push(path);
  }

  const conflicts = repo.conflicts.filter((conflict) => !conflict.resolved).map((c) => c.path);
  const operation = repo.mergeState
    ? repo.mergeState.kind
    : repo.rebaseState
      ? "rebase"
      : repo.bisectState
        ? "bisect"
        : null;

  return {
    branch: current,
    detached: repo.head.type === "detached",
    head: headCommitHash(repo),
    upstream: status.upstream,
    ahead: status.ahead,
    behind: status.behind,
    staged,
    unstaged,
    untracked,
    conflicts,
    clean:
      staged.length === 0 &&
      unstaged.length === 0 &&
      untracked.length === 0 &&
      conflicts.length === 0,
    operation,
  };
}

export function snapshotRepository(repo: GitRepository): OperationSnapshot {
  return {
    head: { ...repo.head },
    branches: structuredClone(repo.branches),
    index: { ...repo.index },
    workingTree: { ...repo.workingTree },
    conflicts: structuredClone(repo.conflicts),
  };
}

export function restoreSnapshot(repo: GitRepository, snapshot: OperationSnapshot) {
  repo.head = { ...snapshot.head };
  repo.branches = structuredClone(snapshot.branches);
  repo.index = { ...snapshot.index };
  repo.workingTree = { ...snapshot.workingTree };
  repo.conflicts = structuredClone(snapshot.conflicts);
}

export function untrackedFiles(repo: GitRepository): string[] {
  const tracked = new Set(Object.keys(repo.index));
  return Object.keys(repo.workingTree)
    .filter((path) => !tracked.has(path) && !isIgnored(path, repo.ignore))
    .sort();
}

export function targetFilesFor(repo: GitRepository, commitHashValue: string): FileMap {
  return repo.commits[commitHashValue]?.files ?? {};
}

/**
 * Check whether switching to the target commit would discard local work.
 * Mirrors Git's "Your local changes would be overwritten" protection.
 */
function checkoutConflicts(
  repo: GitRepository,
  target: FileMap,
): { blocked: string[]; collisions: string[] } {
  const current = headFiles(repo);
  const blocked: string[] = [];
  const collisions: string[] = [];
  const paths = new Set([
    ...Object.keys(current),
    ...Object.keys(target),
    ...Object.keys(repo.index),
    ...Object.keys(repo.workingTree),
  ]);

  for (const path of paths) {
    const currentContent = current[path];
    const targetContent = target[path];
    const indexContent = repo.index[path];
    const workingContent = repo.workingTree[path];
    const targetDiffers = currentContent !== targetContent;
    if (!targetDiffers) continue;
    if (indexContent !== currentContent || workingContent !== currentContent) {
      blocked.push(path);
    }
  }

  for (const path of paths) {
    if (path in current || !(path in target)) continue;
    const stagedContent = repo.index[path];
    const workingContent = repo.workingTree[path];
    if (
      (Object.prototype.hasOwnProperty.call(repo.index, path) && stagedContent !== target[path]) ||
      (Object.prototype.hasOwnProperty.call(repo.workingTree, path) && workingContent !== target[path])
    ) {
      collisions.push(path);
    }
  }
  return { blocked, collisions };
}

function checkoutState(repo: GitRepository, target: FileMap, force = false) {
  const current = headFiles(repo);
  const index = { ...target };
  const workingTree = { ...target };
  const paths = new Set([
    ...Object.keys(current),
    ...Object.keys(target),
    ...Object.keys(repo.index),
    ...Object.keys(repo.workingTree),
  ]);

  for (const path of paths) {
    const currentContent = current[path];
    if (currentContent === target[path]) {
      if (!force) {
        if (Object.prototype.hasOwnProperty.call(repo.index, path)) index[path] = repo.index[path] ?? "";
        else delete index[path];
        if (Object.prototype.hasOwnProperty.call(repo.workingTree, path)) {
          workingTree[path] = repo.workingTree[path] ?? "";
        } else {
          delete workingTree[path];
        }
      }
    } else if (!(path in current) && !(path in target)) {
      if (Object.prototype.hasOwnProperty.call(repo.index, path)) index[path] = repo.index[path] ?? "";
      if (Object.prototype.hasOwnProperty.call(repo.workingTree, path)) {
        workingTree[path] = repo.workingTree[path] ?? "";
      }
    }
  }

  return { index, workingTree };
}

export function switchToBranch(
  repo: GitRepository,
  name: string,
  options: { force?: boolean; now?: number } = {},
): { ok: boolean; message?: string } {
  if (repo.mergeState || repo.rebaseState) {
    return {
      ok: false,
      message:
        "error: you need to resolve your current index first\nfatal: cannot switch branch while merging",
    };
  }
  const branch = repo.branches[name];
  if (!branch) {
    return { ok: false, message: `fatal: invalid reference: ${name}` };
  }
  const target = targetFilesFor(repo, branch.commit);
  const { blocked, collisions } = checkoutConflicts(repo, target);
  if (!options.force && (blocked.length > 0 || collisions.length > 0)) {
    const path = blocked[0] ?? collisions[0] ?? "";
    return {
      ok: false,
      message: `error: Your local changes to the following files would be overwritten by checkout:\n\t${path}\nPlease commit your changes or stash them before you switch branches.\nAborting`,
    };
  }
  const nextState = checkoutState(repo, target, options.force);
  const from = headCommitHash(repo);
  repo.branches[name] = branch;
  repo.head = { type: "branch", branch: name };
  repo.index = nextState.index;
  repo.workingTree = nextState.workingTree;
  repo.conflicts = [];
  repo.mergeState = null;
  repo.rebaseState = null;
  recordReflog(repo, { branch: name, from, to: branch.commit, message: `checkout: moving from ${from ? shortHash(from) : "?"} to ${name}` }, options.now);
  return { ok: true };
}

export function detachAtCommit(
  repo: GitRepository,
  hash: string,
  options: { force?: boolean; now?: number } = {},
): { ok: boolean; message?: string } {
  const target = repo.commits[hash];
  if (!target) return { ok: false, message: `fatal: reference is not a tree: ${hash}` };
  if (repo.mergeState || repo.rebaseState) {
    return { ok: false, message: "fatal: cannot switch branch while merging" };
  }
  const { blocked, collisions } = checkoutConflicts(repo, target.files);
  if (!options.force && (blocked.length > 0 || collisions.length > 0)) {
    return {
      ok: false,
      message: `error: Your local changes to the following files would be overwritten by checkout:\n\t${blocked[0] ?? collisions[0]}\nAborting`,
    };
  }
  const from = headCommitHash(repo);
  const nextState = checkoutState(repo, target.files, options.force);
  repo.head = { type: "detached", commit: target.hash };
  repo.index = nextState.index;
  repo.workingTree = nextState.workingTree;
  repo.conflicts = [];
  recordReflog(
    repo,
    { branch: "HEAD", from, to: hash, message: `checkout: moving from ${from ? shortHash(from) : "?"} to ${shortHash(hash)}` },
    options.now,
  );
  return { ok: true };
}

export function historyFrom(
  repo: GitRepository,
  starts: string[],
  options: { limit?: number } = {},
): GitCommit[] {
  const all = new Set<string>();
  for (const start of starts) {
    for (const hash of reachableFrom(repo, start)) all.add(hash);
  }
  const commits = [...all]
    .map((hash) => repo.commits[hash])
    .filter((commit): commit is GitCommit => Boolean(commit))
    .sort((a, b) => b.timestamp - a.timestamp || a.hash.localeCompare(b.hash));
  return options.limit ? commits.slice(0, options.limit) : commits;
}

/** Commits reachable from HEAD but not from upstream, oldest first. */
export function commitsForRebase(
  repo: GitRepository,
  upstreamCommit: string,
): string[] {
  const head = headCommitHash(repo);
  if (!head) return [];
  const upstreamSet = reachableFrom(repo, upstreamCommit);

  // Prefer the first-parent chain for a linear feature branch.
  const chain: string[] = [];
  let cursor: string | null = head;
  while (cursor && !upstreamSet.has(cursor)) {
    chain.push(cursor);
    cursor = repo.commits[cursor]?.parents[0] ?? null;
  }
  if (chain.length > 0) return chain.reverse();

  return historyFrom(repo, [head])
    .filter((commit) => !upstreamSet.has(commit.hash))
    .map((commit) => commit.hash)
    .reverse();
}

export function buildConflictMarker(
  conflict: Pick<Conflict, "ours" | "theirs">,
  oursLabel = "HEAD",
  theirsLabel = "incoming",
): string {
  const ours = conflict.ours ?? "";
  const theirs = conflict.theirs ?? "";
  return `<<<<<<< ${oursLabel}\n${ours}${ours.endsWith("\n") || ours === "" ? "" : "\n"}=======\n${theirs}${theirs.endsWith("\n") || theirs === "" ? "" : "\n"}>>>>>>> ${theirsLabel}\n`;
}

export function resolutionContent(conflict: Conflict, resolution: ConflictResolution): string {
  switch (resolution) {
    case "ours":
      return conflict.ours ?? "";
    case "theirs":
      return conflict.theirs ?? "";
    case "both":
      return [conflict.ours ?? "", conflict.theirs ?? ""].filter(Boolean).join("\n");
    default:
      return conflict.markerContent ?? conflict.ours ?? "";
  }
}

export function uniqueRefName(repo: GitRepository, name: string): string {
  if (!(name in repo.branches)) return name;
  let suffix = 2;
  while (`${name}-${suffix}` in repo.branches) suffix += 1;
  return `${name}-${suffix}`;
}

export function refDecorations(repo: GitRepository, hash: string): string[] {
  const decorations: string[] = [];
  const current = currentBranchName(repo);
  for (const branch of branchList(repo)) {
    if (branch.commit !== hash) continue;
    decorations.push(branch.name === current ? `HEAD -> ${branch.name}` : branch.name);
  }
  for (const [name, remoteHash] of Object.entries(repo.remoteRefs)) {
    if (remoteHash === hash) decorations.push(name);
  }
  for (const [name, tag] of Object.entries(repo.tags)) {
    if (tag.commit === hash) decorations.push(`tag: ${name}`);
  }
  if (repo.head.type === "detached" && repo.head.commit === hash) decorations.unshift("HEAD");
  return decorations;
}

export function repositoryFingerprint(repo: GitRepository): string {
  return hashString(
    JSON.stringify({
      head: repo.head,
      branches: Object.fromEntries(branchList(repo).map((b) => [b.name, b.commit])),
      index: repo.index,
      working: repo.workingTree,
      conflicts: repo.conflicts.map((c) => [c.path, c.resolved]),
    }),
  );
}
