import type { ParsedArgs } from "../parser";
import { nextId, headCommitHash, headFiles } from "../repository";
import type {
  GitEvent,
  GitEventType,
  InteractivePrompt,
  OutputLine,
  Simulation,
  Tone,
  DeveloperWorkspace,
  GitRepository,
  RemoteRepository,
} from "../types";

export interface CommandContext {
  sim: Simulation;
  developer: DeveloperWorkspace;
  repo: GitRepository;
  remote: RemoteRepository;
  now: number;
  lines: OutputLine[];
  events: GitEvent[];
  explanation: string;
  meta: Record<string, unknown>;
}

export interface HandlerResult {
  ok?: boolean;
  exitCode?: number;
  explanation?: string;
  interactive?: InteractivePrompt;
  clear?: boolean;
}

export type CommandHandler = (ctx: CommandContext, args: ParsedArgs) => HandlerResult;

export function say(ctx: CommandContext, text = "", tone: Tone = "default", bold = false) {
  for (const line of text.split("\n")) ctx.lines.push({ text: line, tone, bold });
}

export function blank(ctx: CommandContext) {
  ctx.lines.push({ text: "" });
}

export function success(ctx: CommandContext, text: string) {
  say(ctx, text, "success");
}

export function warn(ctx: CommandContext, text: string) {
  say(ctx, text, "warning");
}

export function fail(ctx: CommandContext, text: string): HandlerResult {
  say(ctx, text, "error");
  return { ok: false, exitCode: 1 };
}

export function note(ctx: CommandContext, text: string) {
  say(ctx, text, "muted");
}

export function emitEvent(
  ctx: CommandContext,
  type: GitEventType,
  message: string,
  extra: Partial<Omit<GitEvent, "type" | "at" | "message">> = {},
) {
  ctx.events.push({ type, at: ctx.now, message, ...extra });
}

export function addActivity(
  ctx: CommandContext,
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
    | "stash",
  message: string,
  extra: { branch?: string; commit?: string; developerId?: string; developerName?: string } = {},
) {
  ctx.sim.activity.unshift({
    id: nextId("activity"),
    at: ctx.now,
    developerId: extra.developerId ?? ctx.developer.id,
    developerName: extra.developerName ?? ctx.developer.name,
    type,
    message,
    branch: extra.branch,
    commit: extra.commit,
  });
  if (ctx.sim.activity.length > 120) ctx.sim.activity.length = 120;
}

export function requireRepository(ctx: CommandContext): HandlerResult | null {
  if (!ctx.repo.initialized) {
    return fail(
      ctx,
      "fatal: not a git repository (or any of the parent directories): .git\nInitialize one with: git init",
    );
  }
  return null;
}

export function requireCommit(ctx: CommandContext): string | null {
  const head = headCommitHash(ctx.repo);
  if (!head) {
    fail(
      ctx,
      "fatal: your current branch does not have any commits yet\nCreate a commit first: git add . && git commit -m \"Initial commit\"",
    );
    return null;
  }
  return head;
}

export function currentFiles(ctx: CommandContext) {
  return headFiles(ctx.repo);
}

/**
 * Replace the working tree with a new tracked snapshot, preserving files that
 * were untracked (and not being written by the new snapshot).
 */
export function replaceWorkingTree(ctx: CommandContext, nextFiles: Record<string, string>) {
  const tracked = new Set(Object.keys(headFiles(ctx.repo)));
  const preserved: Record<string, string> = {};
  for (const [path, content] of Object.entries(ctx.repo.workingTree)) {
    if (!tracked.has(path) && !(path in nextFiles)) preserved[path] = content;
  }
  ctx.repo.workingTree = { ...nextFiles, ...preserved };
}

export function firstLine(message: string): string {
  return message.split("\n")[0] ?? message;
}

export function humanList(items: string[], conjunction = "and"): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} ${conjunction} ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, ${conjunction} ${items[items.length - 1]}`;
}

export function formatCount(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function isPathMatch(path: string, pattern: string): boolean {
  const clean = pattern.replace(/^\.\//, "").replace(/\/$/, "");
  if (clean === "." || clean === "*") return !path.startsWith(".git/");
  if (clean.endsWith("/")) return path.startsWith(clean);
  return path === clean || path.startsWith(`${clean}/`);
}

export function expandPaths(repo: GitRepository, patterns: string[]): string[] {
  if (patterns.length === 0) return [];
  const all = new Set([...Object.keys(repo.workingTree), ...Object.keys(repo.index)]);
  const paths = new Set<string>();
  for (const pattern of patterns) {
    for (const path of all) {
      if (isPathMatch(path, pattern)) paths.add(path);
    }
  }
  return [...paths].sort();
}

export function applyAlias(repo: GitRepository, tokens: string[]): string[] {
  if (tokens.length === 0) return tokens;
  const [first, ...rest] = tokens;
  const alias = first ? repo.config.aliases[first] : undefined;
  if (!alias) return tokens;
  const aliasTokens = alias.split(/\s+/).filter(Boolean);
  if (alias.startsWith("!")) return tokens;
  return [...aliasTokens, ...rest];
}

export function shortBranchLabel(repo: GitRepository): string {
  return repo.head.type === "branch" ? repo.head.branch : "HEAD (detached)";
}

export { ParsedArgs };
