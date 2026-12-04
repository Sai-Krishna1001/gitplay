/**
 * GitVerse simulation types.
 *
 * The engine models Git's user-visible behaviour rather than its on-disk
 * format. Commits store complete file snapshots instead of individual tree
 * objects; this keeps diffs, merges and rebases simple and deterministic while
 * preserving the concepts learners need to understand. Every simplification is
 * documented in README.md.
 */

export type FileMap = Record<string, string>;

export type Tone =
  | "default"
  | "muted"
  | "success"
  | "error"
  | "warning"
  | "accent"
  | "info";

export interface OutputLine {
  text: string;
  tone?: Tone;
  bold?: boolean;
}

export interface GitIdentity {
  name: string;
  email: string;
}

export interface GitCommit {
  hash: string;
  message: string;
  author: GitIdentity;
  committer: GitIdentity;
  timestamp: number;
  parents: string[];
  files: FileMap;
  tree: string;
}

export interface Branch {
  name: string;
  commit: string;
  upstream?: string;
}

export interface Tag {
  name: string;
  commit: string;
  annotated: boolean;
  message?: string;
}

export type HeadState =
  | { type: "branch"; branch: string }
  | { type: "detached"; commit: string };

export interface RemoteConfig {
  name: string;
  url: string;
}

export interface StashEntry {
  id: string;
  message: string;
  createdAt: number;
  branch: string;
  baseCommit: string;
  index: FileMap;
  working: FileMap;
  untracked: FileMap;
}

export type ConflictResolution = "ours" | "theirs" | "both" | "manual";

export interface Conflict {
  path: string;
  base: string | null;
  ours: string | null;
  theirs: string | null;
  resolved: boolean;
  resolution?: ConflictResolution;
  markerContent?: string;
}

export type OperationKind = "merge" | "cherry-pick" | "revert";

export interface OperationSnapshot {
  head: HeadState;
  branches: Record<string, Branch>;
  index: FileMap;
  workingTree: FileMap;
  conflicts: Conflict[];
}

export interface MergeState {
  kind: OperationKind;
  sourceRef: string;
  sourceCommit: string;
  targetBranch: string;
  baseCommit: string;
  message: string;
  conflicts: Conflict[];
  original: OperationSnapshot;
  cherryPickCommits?: string[];
  squash?: boolean;
}

export interface RebaseGroup {
  commits: string[];
  messages: string[];
  author: GitIdentity;
}

export interface PendingRebaseGroup {
  commits: string[];
  messages: string[];
  author: GitIdentity;
  nextIndex: number;
  files: FileMap;
}

export interface RebaseState {
  upstreamRef: string;
  upstreamCommit: string;
  originalHead: string;
  originalBranch: string;
  todo: string[];
  currentCommit: string | null;
  remaining: string[];
  original: OperationSnapshot;
  completedHashes: string[];
  startedAt: number;
  groups?: RebaseGroup[];
  groupIndex?: number;
  pendingGroup?: PendingRebaseGroup | null;
}

export interface BisectState {
  originalHead: HeadState;
  originalBranch: string | null;
  good: string[];
  bad: string[];
  current: string | null;
  steps: number;
}

export interface ReflogEntry {
  id: string;
  at: number;
  branch: string;
  from: string | null;
  to: string | null;
  message: string;
}

export interface IgnoreRules {
  patterns: string[];
}

export interface GitRepository {
  id: string;
  initialized: boolean;
  config: {
    userName: string;
    userEmail: string;
    defaultBranch: string;
    aliases: Record<string, string>;
    pullRebase: boolean;
    signCommits: boolean;
  };
  head: HeadState;
  previousBranch?: string;
  branches: Record<string, Branch>;
  commits: Record<string, GitCommit>;
  tags: Record<string, Tag>;
  index: FileMap;
  workingTree: FileMap;
  ignore: string[];
  remotes: Record<string, RemoteConfig>;
  remoteRefs: Record<string, string>;
  stashes: StashEntry[];
  reflog: ReflogEntry[];
  conflicts: Conflict[];
  mergeState: MergeState | null;
  rebaseState: RebaseState | null;
  bisectState: BisectState | null;
  createdAt: number;
  commandCount: number;
}

export interface RemoteRepository {
  name: string;
  url: string;
  branches: Record<string, string>;
  commits: Record<string, GitCommit>;
  tags: Record<string, string>;
}

export interface DeveloperWorkspace {
  id: string;
  name: string;
  email: string;
  role: string;
  color: string;
  avatarSeed: string;
  repo: GitRepository;
}

export interface ActivityEvent {
  id: string;
  at: number;
  developerId: string;
  developerName: string;
  type:
    | "commit"
    | "push"
    | "pull"
    | "fetch"
    | "merge"
    | "rebase"
    | "branch"
    | "clone"
    | "conflict"
    | "reset"
    | "revert"
    | "stash";
  message: string;
  branch?: string;
  commit?: string;
}

export interface ReviewComment {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  path?: string;
  line?: number;
  createdAt: number;
}

export interface PullRequest {
  id: string;
  number: number;
  title: string;
  body: string;
  sourceBranch: string;
  targetBranch: string;
  authorId: string;
  authorName: string;
  status: "open" | "approved" | "merged" | "closed";
  createdAt: number;
  mergedAt?: number;
  comments: ReviewComment[];
}

export interface Simulation {
  id: string;
  name: string;
  projectName: string;
  description: string;
  developers: DeveloperWorkspace[];
  activeDeveloperId: string;
  remote: RemoteRepository;
  activity: ActivityEvent[];
  pullRequests: PullRequest[];
  createdAt: number;
}

export type GitEventType =
  | "repo:init"
  | "file:stage"
  | "file:unstage"
  | "file:write"
  | "file:delete"
  | "file:restore"
  | "commit:create"
  | "commit:amend"
  | "commit:revert"
  | "head:move"
  | "branch:create"
  | "branch:switch"
  | "branch:delete"
  | "merge:start"
  | "merge:conflict"
  | "merge:complete"
  | "rebase:start"
  | "rebase:step"
  | "rebase:complete"
  | "cherry-pick:complete"
  | "conflict:resolve"
  | "reset:soft"
  | "reset:mixed"
  | "reset:hard"
  | "stash:save"
  | "stash:apply"
  | "stash:drop"
  | "remote:fetch"
  | "remote:push"
  | "remote:pull"
  | "remote:reject"
  | "tag:create"
  | "bisect:step";

export interface GitEvent {
  type: GitEventType;
  at: number;
  message: string;
  paths?: string[];
  branch?: string;
  commit?: string;
  tag?: string;
  target?: "working" | "index" | "local" | "remote" | "graph";
}

export interface InteractiveRebaseItem {
  hash: string;
  message: string;
  action: "pick" | "squash" | "drop";
}

export interface InteractivePrompt {
  kind: "rebase";
  upstreamRef: string;
  upstreamCommit: string;
  items: InteractiveRebaseItem[];
}

export interface CommandResult {
  id: string;
  input: string;
  command: string;
  subcommand: string;
  ok: boolean;
  exitCode: number;
  lines: OutputLine[];
  events: GitEvent[];
  explanation: string;
  durationMs: number;
  interactive?: InteractivePrompt;
  meta?: Record<string, unknown>;
}

export interface StatusEntry {
  path: string;
  code: "A" | "M" | "D" | "R" | "U";
  label: string;
}

export interface StatusSummary {
  branch: string | null;
  detached: boolean;
  head: string | null;
  upstream?: string;
  ahead: number;
  behind: number;
  staged: StatusEntry[];
  unstaged: StatusEntry[];
  untracked: string[];
  conflicts: string[];
  clean: boolean;
  operation: "merge" | "rebase" | "cherry-pick" | "revert" | "bisect" | null;
}

export interface CommandRunOptions {
  now?: number;
  /** Force a command to run even if the terminal would otherwise block it. */
  interactivePlan?: InteractiveRebaseItem[];
}

export interface ParsedCommand {
  raw: string;
  tokens: string[];
  program: string;
  subcommand: string;
  args: string[];
}

export interface ValidationCheck {
  id: string;
  label: string;
  passed: boolean;
  detail?: string;
}

export interface ValidationResult {
  passed: boolean;
  checks: ValidationCheck[];
}
