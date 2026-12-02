import { shortHash } from "./hash";
import { parseCommandLine, ParsedArgs, suggestCommand, tokenize } from "./parser";
import {
  currentBranchName,
  getStatus,
  headCommitHash,
  headFiles,
  historyFrom,
  isIgnored,
  nextId,
  refDecorations,
  resolveRevision,
  untrackedFiles,
} from "./repository";
import type {
  CommandResult,
  DeveloperWorkspace,
  GitEvent,
  OutputLine,
  Simulation,
} from "./types";
import { add, clean, commit, config, diff, init, log, mv, reset, restore, rm, show, stash, status } from "./commands/basics";
import { branch, checkout, switchCommand, tag } from "./commands/branching";
import {
  bisect,
  cherryPick,
  merge,
  mergeBaseCommand,
  rebase,
  revert,
} from "./commands/operations";
import { clone, fetch, pull, push, remote } from "./commands/remotes";
import { blank, fail, say, type CommandContext } from "./commands/shared";

const GIT_COMMANDS = [
  "init",
  "clone",
  "status",
  "add",
  "commit",
  "log",
  "show",
  "diff",
  "restore",
  "reset",
  "rm",
  "mv",
  "stash",
  "clean",
  "config",
  "branch",
  "switch",
  "checkout",
  "tag",
  "merge",
  "merge-base",
  "rebase",
  "cherry-pick",
  "revert",
  "bisect",
  "remote",
  "fetch",
  "pull",
  "push",
  "reflog",
  "rev-parse",
  "ls-files",
] as const;

export const GIT_SUBCOMMANDS: string[] = [...GIT_COMMANDS];

function reflog(ctx: CommandContext, args: ParsedArgs) {
  if (!ctx.repo.initialized) return fail(ctx, "fatal: not a git repository");
  const limitValue = args.value("-n", "--max-count");
  const limit = limitValue ? Math.max(1, Number(limitValue) || 20) : 30;
  const entries = ctx.repo.reflog.slice(0, limit);
  if (entries.length === 0) {
    say(ctx, "No reflog entries yet.", "muted");
    return { ok: true };
  }
  for (const entry of entries) {
    const toHash = entry.to ? shortHash(entry.to) : "0000000";
    say(ctx, `${toHash} HEAD@{${ctx.repo.reflog.indexOf(entry)}}: ${entry.message}`);
  }
  ctx.explanation =
    "The reflog is a local journal of where HEAD and branch refs have pointed. It is how you recover commits after a reset or bad rebase.";
  return { ok: true };
}

function revParse(ctx: CommandContext, args: ParsedArgs) {
  const target = args.positionals[0] ?? "HEAD";
  const hash = resolveRevision(ctx.repo, target);
  if (!hash) return fail(ctx, `fatal: ambiguous argument '${target}': unknown revision`);
  if (args.has("--short")) say(ctx, shortHash(hash));
  else say(ctx, hash);
  return { ok: true };
}

function lsFiles(ctx: CommandContext, args: ParsedArgs) {
  if (!ctx.repo.initialized) return fail(ctx, "fatal: not a git repository");
  const paths = args.has("--others") ? untrackedFiles(ctx.repo) : Object.keys(ctx.repo.index).sort();
  for (const path of paths) say(ctx, path);
  ctx.explanation = args.has("--others")
    ? "git ls-files --others lists untracked files that are not ignored."
    : "git ls-files lists what is in the index, i.e. what the next commit would contain.";
  return { ok: true };
}

function shellHelp(ctx: CommandContext) {
  say(ctx, "Available shell commands:", "warning", true);
  say(ctx, "  ls [path]          list working tree files");
  say(ctx, "  cat <file>         print a file from the working tree");
  say(ctx, "  echo <text>        print text");
  say(ctx, "  touch <file>       create an empty untracked file");
  say(ctx, "  pwd                show the workspace path");
  say(ctx, "  clear              clear the terminal");
  say(ctx, "  open <page>        jump to a workspace panel");
  blank(ctx);
  say(ctx, "Git commands can be typed with or without the leading 'git'.", "muted");
  say(ctx, "Try: status, add ., commit -m \"message\", log --oneline --graph", "muted");
  return { ok: true };
}

function runShell(ctx: CommandContext, program: string, args: string[], input: string) {
  const repo = ctx.repo;
  switch (program) {
    case "clear":
      return { ok: true, clear: true };
    case "help":
      return shellHelp(ctx);
    case "pwd":
      say(ctx, `/home/${ctx.developer.id}/${ctx.sim.projectName}`);
      return { ok: true };
    case "whoami":
      say(ctx, ctx.repo.config.userEmail || ctx.developer.email);
      return { ok: true };
    case "date":
      say(ctx, new Date(ctx.now).toString());
      return { ok: true };
    case "history":
      for (const line of ctx.meta.history as string[] ?? []) say(ctx, `  ${line}`, "muted");
      return { ok: true };
    case "echo": {
      const tokens = tokenize(input);
      const body = tokens.slice(1).join(" ");
      const redirectIndex = tokens.indexOf(">");
      if (redirectIndex > 0) {
        const path = tokens[redirectIndex + 1];
        if (!path) return fail(ctx, "bash: syntax error near unexpected token `newline'");
        const content = tokens.slice(1, redirectIndex).join(" ");
        repo.workingTree[path] = `${content}\n`;
        say(ctx, `Wrote ${path}`, "success");
        return { ok: true };
      }
      say(ctx, body);
      return { ok: true };
    }
    case "ls": {
      const pattern = args.find((arg) => !arg.startsWith("-"));
      const paths = Object.keys(repo.workingTree)
        .filter((path) => !pattern || path.startsWith(pattern.replace(/\/$/, "")))
        .sort();
      if (paths.length === 0) {
        say(ctx, "(empty)", "muted");
        return { ok: true };
      }
      const showAll = args.includes("-a") || args.includes("-la") || args.includes("-l");
      for (const path of paths) {
        if (showAll) {
          const lines = (repo.workingTree[path] ?? "").split("\n").length - 1;
          say(ctx, `${lines.toString().padStart(5)}  ${path}`);
        } else {
          say(ctx, path);
        }
      }
      return { ok: true };
    }
    case "cat": {
      const target = args[0];
      if (!target) return fail(ctx, "cat: missing operand");
      const content = repo.workingTree[target];
      if (content === undefined) return fail(ctx, `cat: ${target}: No such file or directory`);
      say(ctx, content);
      return { ok: true };
    }
    case "touch": {
      const target = args[0];
      if (!target) return fail(ctx, "touch: missing file operand");
      if (!(target in repo.workingTree)) repo.workingTree[target] = "";
      say(ctx, `Created ${target}`, "muted");
      return { ok: true };
    }
    case "open": {
      const page = args[0] ?? "playground";
      ctx.meta.openPage = page;
      say(ctx, `Opening ${page}...`, "accent");
      return { ok: true };
    }
    default:
      return fail(ctx, `bash: ${program}: command not found`);
  }
}

export interface RunCommandOptions {
  now?: number;
  developerId?: string;
  history?: string[];
  interactivePlan?: import("./types").InteractiveRebaseItem[];
}

function findDeveloper(sim: Simulation, developerId?: string): DeveloperWorkspace | null {
  if (developerId) {
    return sim.developers.find((developer) => developer.id === developerId) ?? null;
  }
  return sim.developers.find((developer) => developer.id === sim.activeDeveloperId) ?? sim.developers[0] ?? null;
}

function handleEmptyCommand(ctx: CommandContext, input: string): CommandResult {
  return {
    id: nextId("command"),
    input,
    command: "",
    subcommand: "",
    ok: true,
    exitCode: 0,
    lines: ctx.lines,
    events: ctx.events,
    explanation: "",
    durationMs: 0,
  };
}

/**
 * Execute a command line against a simulation, mutating the developer's
 * repository. The caller owns cloning for undo/history snapshots.
 */
export function runCommand(
  sim: Simulation,
  input: string,
  options: RunCommandOptions = {},
): CommandResult {
  const started = Date.now();
  const developer = findDeveloper(sim, options.developerId);
  if (!developer) {
    return {
      id: nextId("command"),
      input,
      command: "",
      subcommand: "",
      ok: false,
      exitCode: 1,
      lines: [{ text: "fatal: no workspace is available", tone: "error" }],
      events: [],
      explanation: "",
      durationMs: 0,
    };
  }
  const now = options.now ?? Date.now();
  const ctx: CommandContext = {
    sim,
    developer,
    repo: developer.repo,
    remote: sim.remote,
    now,
    lines: [],
    events: [],
    explanation: "",
    meta: { history: options.history ?? [], interactivePlan: options.interactivePlan },
  };

  const trimmed = input.trim();
  if (!trimmed) return handleEmptyCommand(ctx, input);

  const parsed = parseCommandLine(trimmed);
  developer.repo.commandCount += 1;

  let result: ReturnType<typeof init> = { ok: true };
  if (parsed.program !== "git") {
    result = runShell(ctx, parsed.program, parsed.args, trimmed);
  } else if (!parsed.subcommand) {
    say(ctx, "usage: git <command> [<args>]", "muted");
    say(ctx, "Type 'help' to browse common commands.", "muted");
  } else if (parsed.subcommand === "--version" || parsed.subcommand === "version") {
    say(ctx, `git version 2.52.0 (gitverse simulation)`);
  } else if (parsed.subcommand === "help") {
    result = shellHelp(ctx);
  } else {
    const args = new ParsedArgs(parsed.args, [
      "-m",
      "--message",
      "-b",
      "-B",
      "-c",
      "-C",
      "--create",
      "--force-create",
      "--detach",
      "-n",
      "--max-count",
      "--source",
      "--onto",
      "--author",
      "--depth",
    ]);
    const handler = commandFor(parsed.subcommand);
    if (!handler) {
      const suggestion = suggestCommand(parsed.subcommand, GIT_SUBCOMMANDS);
      say(ctx, `git: '${parsed.subcommand}' is not a git command. See 'git --help'.`, "error");
      if (suggestion) {
        say(ctx, "", "muted");
        say(ctx, `The most similar command is`, "muted");
        say(ctx, `\t${suggestion}`, "accent");
      }
      result = { ok: false, exitCode: 1 };
    } else {
      const aliasedTokens = ctx.repo.config.aliases[parsed.subcommand]
        ? tokenize(`${ctx.repo.config.aliases[parsed.subcommand]} ${parsed.args.join(" ")}`)
        : null;
      if (aliasedTokens && aliasedTokens.length > 0) {
        const aliasCommand = aliasedTokens[0] ?? "";
        const aliasHandler = commandFor(aliasCommand);
        if (aliasHandler) {
          result = aliasHandler(ctx, new ParsedArgs(aliasedTokens.slice(1), []));
        } else {
          result = fail(ctx, `error: alias '${parsed.subcommand}' expands to unknown command '${aliasCommand}'`);
        }
      } else {
        result = handler(ctx, args);
      }
    }
  }

  const ok = result.ok !== false;
  return {
    id: nextId("command"),
    input: trimmed,
    command: parsed.program === "git" ? "git" : parsed.program,
    subcommand: parsed.subcommand,
    ok,
    exitCode: result.exitCode ?? (ok ? 0 : 1),
    lines: ctx.lines,
    events: ctx.events,
    explanation: result.explanation ?? ctx.explanation,
    durationMs: Math.max(0, Date.now() - started),
    interactive: result.interactive,
    meta: Object.keys(ctx.meta).length > 0 ? ctx.meta : undefined,
  };
}

function commandFor(subcommand: string) {
  switch (subcommand) {
    case "init":
      return init;
    case "status":
      return status;
    case "add":
      return add;
    case "commit":
      return commit;
    case "log":
      return log;
    case "show":
      return show;
    case "diff":
      return diff;
    case "restore":
      return restore;
    case "reset":
      return reset;
    case "rm":
      return rm;
    case "mv":
      return mv;
    case "stash":
      return stash;
    case "clean":
      return clean;
    case "config":
      return config;
    case "branch":
      return branch;
    case "switch":
      return switchCommand;
    case "checkout":
      return checkout;
    case "tag":
      return tag;
    case "merge":
      return merge;
    case "merge-base":
      return mergeBaseCommand;
    case "rebase":
      return rebase;
    case "cherry-pick":
      return cherryPick;
    case "revert":
      return revert;
    case "bisect":
      return bisect;
    case "remote":
      return remote;
    case "fetch":
      return fetch;
    case "pull":
      return pull;
    case "push":
      return push;
    case "clone":
      return clone;
    case "reflog":
      return reflog;
    case "rev-parse":
      return revParse;
    case "ls-files":
      return lsFiles;
    default:
      return null;
  }
}

/* -------------------------------------------------------------------------- */
/*                          Derived read-only helpers                         */
/* -------------------------------------------------------------------------- */

export function branchSummaries(repo: DeveloperWorkspace["repo"]) {
  return Object.values(repo.branches)
    .map((branchItem) => ({
      ...branchItem,
      current: repo.head.type === "branch" && repo.head.branch === branchItem.name,
      decorations: refDecorations(repo, branchItem.commit),
    }))
    .sort((a, b) => Number(b.current) - Number(a.current) || a.name.localeCompare(b.name));
}

export function commitList(repo: DeveloperWorkspace["repo"], limit = 60) {
  const starts = new Set<string>();
  const head = headCommitHash(repo);
  if (head) starts.add(head);
  for (const branchItem of Object.values(repo.branches)) starts.add(branchItem.commit);
  for (const hash of Object.values(repo.remoteRefs)) starts.add(hash);
  if (starts.size === 0) return [];
  return historyFrom(repo, [...starts], { limit });
}

export function workingFiles(repo: DeveloperWorkspace["repo"]): { path: string; status: string; tracked: boolean }[] {
  const status = getStatus(repo);
  const staged = new Map(status.staged.map((entry) => [entry.path, entry.code]));
  const unstaged = new Map(status.unstaged.map((entry) => [entry.path, entry.code]));
  const conflict = new Set(status.conflicts);
  const untrackedSet = new Set(status.untracked);
  return Object.keys(repo.workingTree)
    .sort()
    .map((path) => {
      let code = " ";
      if (conflict.has(path)) code = "U";
      else if (staged.has(path) && unstaged.has(path)) code = "M";
      else if (staged.has(path)) code = staged.get(path) ?? " ";
      else if (unstaged.has(path)) code = unstaged.get(path) ?? " ";
      else if (untrackedSet.has(path)) code = "?";
      return {
        path,
        status: code,
        tracked: path in repo.index,
      };
    });
}

export function ignoredFiles(repo: DeveloperWorkspace["repo"]): string[] {
  return Object.keys(repo.workingTree).filter((path) => isIgnored(path, repo.ignore));
}

export function describeHead(repo: DeveloperWorkspace["repo"]): string {
  const branchName = currentBranchName(repo);
  if (branchName) {
    const upstream = repo.branches[branchName]?.upstream;
    return upstream ? `${branchName} → ${upstream}` : branchName;
  }
  const hash = headCommitHash(repo);
  return hash ? `detached @ ${shortHash(hash)}` : "no commits";
}

export function trackedCount(repo: DeveloperWorkspace["repo"]): number {
  return Object.keys(headFiles(repo)).length;
}

export function explanationFor(subcommand: string, result: CommandResult): string {
  if (result.explanation) return result.explanation;
  const fallback: Record<string, string> = {
    status: "Status compares your working tree, the index, and the last commit.",
    add: "Staging copies file contents into the index, the snapshot the next commit will record.",
    commit: "A commit records the index plus metadata, producing a content-addressed hash.",
    branch: "Branches are cheap pointers to commits; HEAD says which one is checked out.",
    merge: "Merging combines histories. Git finds the merge base and performs a three-way merge.",
    rebase: "Rebase replays your commits on a new base, rewriting their hashes.",
    fetch: "Fetch updates remote-tracking branches without touching your working tree.",
    push: "Push uploads local commits and advances the remote branch ref.",
  };
  return fallback[subcommand] ?? "";
}

export type { CommandResult, GitEvent, OutputLine };
