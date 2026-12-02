export type CommandCategory =
  | "Setup"
  | "Snapshot"
  | "Branching"
  | "History"
  | "Remote"
  | "Recovery"
  | "Inspection";

export interface CommandReference {
  command: string;
  category: CommandCategory;
  summary: string;
  syntax: string;
  example: string;
  flags: { flag: string; description: string }[];
  detail: string;
  danger?: "low" | "medium" | "high";
  related?: string[];
}

export const commandReference: CommandReference[] = [
  {
    command: "git init",
    category: "Setup",
    summary: "Create a new repository in the current directory.",
    syntax: "git init [directory]",
    example: "git init",
    flags: [
      { flag: "-b <name>", description: "Set the initial branch name" },
      { flag: "--bare", description: "Create a repository with no working tree" },
    ],
    detail:
      "Writes the .git directory and an initial HEAD. The default branch is unborn until the first commit.",
    danger: "low",
    related: ["git clone", "git status"],
  },
  {
    command: "git clone",
    category: "Setup",
    summary: "Copy a remote repository and check out its default branch.",
    syntax: "git clone <url> [directory]",
    example: "git clone git@github.com:gitverse/taskflow.git",
    flags: [
      { flag: "--depth <n>", description: "Create a shallow clone with limited history" },
      { flag: "--branch <name>", description: "Check out a specific branch" },
      { flag: "--recurse-submodules", description: "Initialise submodules too" },
    ],
    detail:
      "Creates a local repository, copies objects, configures origin, creates remote-tracking refs, and checks out the default branch.",
    danger: "low",
    related: ["git remote", "git fetch"],
  },
  {
    command: "git status",
    category: "Inspection",
    summary: "Compare HEAD, the index, and the working tree.",
    syntax: "git status [--short] [--branch]",
    example: "git status --short --branch",
    flags: [
      { flag: "-s, --short", description: "Compact two-column output" },
      { flag: "-b, --branch", description: "Show branch and upstream state" },
      { flag: "--porcelain", description: "Stable machine-readable format" },
    ],
    detail:
      "The fastest way to answer where you are, what is staged, what is unstaged, and whether an operation is in progress.",
    danger: "low",
    related: ["git diff", "git add", "git log"],
  },
  {
    command: "git add",
    category: "Snapshot",
    summary: "Copy working tree content into the index.",
    syntax: "git add <pathspec>...",
    example: "git add src/ README.md",
    flags: [
      { flag: "-A, --all", description: "Stage all changes including deletions" },
      { flag: "-u, --update", description: "Stage tracked files only" },
      { flag: "-p, --patch", description: "Interactively choose hunks" },
      { flag: "-f, --force", description: "Stage ignored files" },
    ],
    detail:
      "Staging is the deliberate step between editing and committing. The index is exactly what the next commit will record.",
    danger: "low",
    related: ["git restore", "git commit", "git diff --staged"],
  },
  {
    command: "git commit",
    category: "Snapshot",
    summary: "Record the index as a new commit.",
    syntax: "git commit [-m <message>] [--amend] [-a]",
    example: 'git commit -m "feat: add task filters"',
    flags: [
      { flag: "-m <msg>", description: "Provide the commit message inline" },
      { flag: "-a", description: "Stage tracked changes first" },
      { flag: "--amend", description: "Replace the previous commit" },
      { flag: "--allow-empty", description: "Commit with no tree change" },
    ],
    detail:
      "Creates a commit object from the index, author, timestamp, parents, and message. Changing any of those produces a new hash.",
    danger: "medium",
    related: ["git add", "git log", "git reset"],
  },
  {
    command: "git diff",
    category: "Inspection",
    summary: "Show changes between two snapshots.",
    syntax: "git diff [--staged] [<commit>] [-- <path>]",
    example: "git diff --staged",
    flags: [
      { flag: "--staged, --cached", description: "Compare HEAD with the index" },
      { flag: "--stat", description: "Summarise changed files" },
      { flag: "--name-only", description: "List changed paths only" },
      { flag: "--quiet", description: "Exit code only, useful in scripts" },
    ],
    detail:
      "With no arguments, compares the working tree with the index. Untracked files are not included until they are added.",
    danger: "low",
    related: ["git status", "git show", "git add"],
  },
  {
    command: "git log",
    category: "History",
    summary: "Walk history backwards from one or more refs.",
    syntax: "git log [--oneline] [--graph] [--all] [-n <count>]",
    example: "git log --oneline --graph --all -n 20",
    flags: [
      { flag: "--oneline", description: "One line per commit" },
      { flag: "--graph", description: "ASCII topology" },
      { flag: "--all", description: "Include every ref" },
      { flag: "--stat", description: "Show file change summary" },
      { flag: "--reverse", description: "Oldest first" },
    ],
    detail:
      "Log follows parent pointers. A commit can have multiple parents after a merge, which is why history is a graph rather than a line.",
    danger: "low",
    related: ["git show", "git reflog", "git diff"],
  },
  {
    command: "git show",
    category: "Inspection",
    summary: "Print one object: commit, tag, tree, or blob.",
    syntax: "git show [<object>] [--stat] [--no-patch]",
    example: "git show HEAD --stat",
    flags: [
      { flag: "-s, --no-patch", description: "Metadata only" },
      { flag: "--stat", description: "File summary instead of full diff" },
      { flag: "<rev>:<path>", description: "Read a file from a commit" },
    ],
    detail:
      "For a commit, shows metadata and the diff against its first parent. Annotated tags also print their tag object.",
    danger: "low",
    related: ["git log", "git diff"],
  },
  {
    command: "git branch",
    category: "Branching",
    summary: "List, create, rename, or delete branch refs.",
    syntax: "git branch [<name>] [-d <name>] [-m <old> <new>]",
    example: "git branch -vv",
    flags: [
      { flag: "-a, --all", description: "Include remote-tracking branches" },
      { flag: "-d, --delete", description: "Delete only if merged" },
      { flag: "-D", description: "Force delete unmerged branch" },
      { flag: "-m, --move", description: "Rename a branch" },
      { flag: "--merged", description: "List merged branches" },
    ],
    detail:
      "A branch is a pointer to a commit. Creating one writes a ref; deleting one removes the ref but leaves commits reachable until garbage collection.",
    danger: "medium",
    related: ["git switch", "git checkout", "git merge"],
  },
  {
    command: "git switch",
    category: "Branching",
    summary: "Change branches with a focused command.",
    syntax: "git switch <branch> | -c <new-branch> | --detach <commit>",
    example: "git switch -c feature/task-filters",
    flags: [
      { flag: "-c <name>", description: "Create and switch" },
      { flag: "-C <name>", description: "Create or reset and switch" },
      { flag: "--detach", description: "Detach HEAD at a commit" },
      { flag: "-f, --force", description: "Discard local changes to switch" },
    ],
    detail:
      "Switch updates HEAD, the index, and tracked working tree files. It refuses to overwrite uncommitted changes unless forced.",
    danger: "medium",
    related: ["git branch", "git checkout", "git restore"],
  },
  {
    command: "git checkout",
    category: "Branching",
    summary: "Switch branches or restore paths — the older, overloaded command.",
    syntax: "git checkout <branch> | -b <branch> | -- <path>",
    example: "git checkout main",
    flags: [
      { flag: "-b <name>", description: "Create and switch" },
      { flag: "-- <path>", description: "Restore paths from the index" },
      { flag: "-f", description: "Force the switch" },
    ],
    detail:
      "Checkout handles both branch switching and path restoration. Modern Git splits these into switch and restore for clarity.",
    danger: "medium",
    related: ["git switch", "git restore"],
  },
  {
    command: "git merge",
    category: "Branching",
    summary: "Integrate another branch into the current one.",
    syntax: "git merge [--no-ff] [--squash] <branch>",
    example: "git merge --no-ff feature/task-filters",
    flags: [
      { flag: "--ff-only", description: "Fail if not a fast-forward" },
      { flag: "--no-ff", description: "Always create a merge commit" },
      { flag: "--squash", description: "Stage the result without committing" },
      { flag: "--abort", description: "Abort an in-progress merge" },
      { flag: "--continue", description: "Conclude after resolving conflicts" },
    ],
    detail:
      "Uses the merge base for a three-way merge. A clean fast-forward only moves the branch pointer; divergent branches create a two-parent commit.",
    danger: "medium",
    related: ["git merge-base", "git rebase", "git diff"],
  },
  {
    command: "git merge-base",
    category: "Inspection",
    summary: "Find the best common ancestor of two commits.",
    syntax: "git merge-base <commit> <commit>",
    example: "git merge-base main feature/task-filters",
    flags: [{ flag: "--is-ancestor", description: "Exit 0 if the first is an ancestor" }],
    detail:
      "The merge base is the reference snapshot for a three-way merge and the comparison point for a three-dot diff.",
    danger: "low",
    related: ["git merge", "git diff"],
  },
  {
    command: "git rebase",
    category: "History",
    summary: "Replay commits on top of a new base.",
    syntax: "git rebase [-i] <upstream>",
    example: "git rebase origin/main",
    flags: [
      { flag: "-i, --interactive", description: "Reorder, squash, or drop commits" },
      { flag: "--continue", description: "Resume after resolving conflicts" },
      { flag: "--abort", description: "Restore the pre-rebase state" },
      { flag: "--skip", description: "Drop the current conflicting commit" },
    ],
    detail:
      "Rebase creates new commits with new hashes. Use it for private branches; avoid rewriting commits others already depend on.",
    danger: "high",
    related: ["git reset", "git revert", "git reflog"],
  },
  {
    command: "git reset",
    category: "Recovery",
    summary: "Move the branch pointer and optionally reset the index or working tree.",
    syntax: "git reset [--soft | --mixed | --hard] <commit>",
    example: "git reset --soft HEAD~1",
    flags: [
      { flag: "--soft", description: "Move HEAD only; keep changes staged" },
      { flag: "--mixed", description: "Move HEAD and reset the index" },
      { flag: "--hard", description: "Also overwrite tracked files" },
      { flag: "--keep", description: "Reset while preserving local changes" },
    ],
    detail:
      "Reset is a local history rewrite. --hard is destructive to uncommitted work; the reflog can recover commits but not untracked files.",
    danger: "high",
    related: ["git revert", "git restore", "git reflog"],
  },
  {
    command: "git revert",
    category: "Recovery",
    summary: "Append a commit that undoes another commit.",
    syntax: "git revert <commit>",
    example: "git revert HEAD",
    flags: [
      { flag: "--no-edit", description: "Use the generated message" },
      { flag: "--continue", description: "Finish after resolving conflicts" },
      { flag: "--abort", description: "Cancel the revert" },
    ],
    detail:
      "Revert is safe for shared history because it adds a new commit instead of moving refs. It can conflict if later changes touched the same lines.",
    danger: "low",
    related: ["git reset", "git cherry-pick"],
  },
  {
    command: "git cherry-pick",
    category: "Recovery",
    summary: "Apply the change from one commit onto the current branch.",
    syntax: "git cherry-pick <commit>...",
    example: "git cherry-pick a1b2c3d",
    flags: [
      { flag: "-n, --no-commit", description: "Apply without committing" },
      { flag: "--continue", description: "Resume after a conflict" },
      { flag: "--abort", description: "Cancel the cherry-pick" },
    ],
    detail:
      "Cherry-pick computes the diff from the chosen commit's parent and applies it here, creating a new commit with a new hash.",
    danger: "medium",
    related: ["git revert", "git rebase"],
  },
  {
    command: "git restore",
    category: "Recovery",
    summary: "Restore working tree or index content from a snapshot.",
    syntax: "git restore [--staged] [--source <commit>] <path>",
    example: "git restore --staged src/app.ts",
    flags: [
      { flag: "--staged", description: "Restore the index from HEAD" },
      { flag: "--worktree", description: "Restore files from the index" },
      { flag: "-s <commit>", description: "Use another source snapshot" },
    ],
    detail:
      "Restore is the modern, focused replacement for checkout's path mode. Restoring the worktree discards uncommitted edits for those paths.",
    danger: "high",
    related: ["git checkout", "git reset", "git add"],
  },
  {
    command: "git stash",
    category: "Recovery",
    summary: "Park changes and return to HEAD, or restore them later.",
    syntax: "git stash [push|list|apply|pop|drop|show]",
    example: 'git stash push -u -m "wip: filters"',
    flags: [
      { flag: "-u, --include-untracked", description: "Include untracked files" },
      { flag: "-m <msg>", description: "Describe the stash" },
      { flag: "apply", description: "Restore and keep the entry" },
      { flag: "pop", description: "Restore and drop on success" },
      { flag: "show -p", description: "Inspect the stashed diff" },
    ],
    detail:
      "A stash is a special commit-like entry stored locally. Applying it is a three-way merge and can conflict.",
    danger: "medium",
    related: ["git reset", "git switch"],
  },
  {
    command: "git clean",
    category: "Recovery",
    summary: "Delete untracked files from the working tree.",
    syntax: "git clean [-n] [-f] [-d] [-x]",
    example: "git clean -nd",
    flags: [
      { flag: "-n, --dry-run", description: "Preview what would be deleted" },
      { flag: "-f, --force", description: "Required to delete" },
      { flag: "-d", description: "Include untracked directories" },
      { flag: "-x", description: "Include ignored files" },
    ],
    detail:
      "Clean is permanently destructive: deleted untracked files are not in Git and cannot be recovered from the reflog. Always dry-run first.",
    danger: "high",
    related: ["git status", "git stash"],
  },
  {
    command: "git rm",
    category: "Snapshot",
    summary: "Stop tracking files and optionally delete them.",
    syntax: "git rm [--cached] [-f] <path>",
    example: "git rm --cached .env",
    flags: [
      { flag: "--cached", description: "Untrack but keep the file on disk" },
      { flag: "-f, --force", description: "Remove despite local modifications" },
      { flag: "-r", description: "Recurse into directories" },
    ],
    detail:
      "Removes the path from the index and stages the deletion. --cached is useful for files that should become untracked.",
    danger: "high",
    related: ["git mv", "git restore"],
  },
  {
    command: "git mv",
    category: "Snapshot",
    summary: "Move or rename a file and stage both sides.",
    syntax: "git mv <source> <destination>",
    example: "git mv src/app.ts src/main.ts",
    flags: [],
    detail:
      "A convenience wrapper around a filesystem move plus staging the deletion and addition. Git infers renames when displaying diffs.",
    danger: "medium",
    related: ["git rm", "git add"],
  },
  {
    command: "git remote",
    category: "Remote",
    summary: "Manage named remote URLs.",
    syntax: "git remote [-v] [add|remove|set-url|show] <name> [url]",
    example: "git remote add origin git@github.com:gitverse/taskflow.git",
    flags: [
      { flag: "-v, --verbose", description: "Show fetch and push URLs" },
      { flag: "show <name>", description: "Inspect tracked remote branches" },
      { flag: "set-url <name> <url>", description: "Change the URL" },
    ],
    detail:
      "Adding a remote only stores configuration. Fetch or push is required to exchange objects and refs.",
    danger: "low",
    related: ["git fetch", "git push", "git pull"],
  },
  {
    command: "git fetch",
    category: "Remote",
    summary: "Download objects and update remote-tracking refs.",
    syntax: "git fetch [remote] [branch]",
    example: "git fetch origin",
    flags: [
      { flag: "--all", description: "Fetch every remote" },
      { flag: "--prune", description: "Delete stale remote-tracking refs" },
      { flag: "--tags", description: "Fetch tags too" },
    ],
    detail:
      "Fetch never touches your local branches or working tree. It is the safe way to inspect incoming work.",
    danger: "low",
    related: ["git pull", "git log", "git remote"],
  },
  {
    command: "git pull",
    category: "Remote",
    summary: "Fetch and integrate the remote branch.",
    syntax: "git pull [--rebase | --no-rebase] [remote] [branch]",
    example: "git pull --rebase origin main",
    flags: [
      { flag: "--rebase", description: "Replay local commits on the remote tip" },
      { flag: "--no-rebase", description: "Merge the remote branch" },
      { flag: "--ff-only", description: "Refuse non-fast-forward integration" },
    ],
    detail:
      "Pull is fetch plus merge or rebase. A fast-forward simply moves your branch when there are no local commits.",
    danger: "medium",
    related: ["git fetch", "git merge", "git rebase"],
  },
  {
    command: "git push",
    category: "Remote",
    summary: "Upload commits and update a remote ref.",
    syntax: "git push [-u] [remote] [branch]",
    example: "git push -u origin feature/task-filters",
    flags: [
      { flag: "-u, --set-upstream", description: "Track the remote branch" },
      { flag: "--tags", description: "Push tags too" },
      { flag: "-f, --force", description: "Replace remote history (dangerous)" },
      { flag: "--force-with-lease", description: "Force only if the remote is unchanged" },
      { flag: "-d, --delete", description: "Delete the remote branch" },
    ],
    detail:
      "Push is fast-forward-only by default. A rejection means the remote has commits you do not have; fetch and integrate first.",
    danger: "high",
    related: ["git fetch", "git pull", "git branch"],
  },
  {
    command: "git tag",
    category: "Branching",
    summary: "Create, list, or delete static refs.",
    syntax: "git tag [-a] [-m <msg>] <name> [<commit>]",
    example: 'git tag -a v1.0.0 -m "Release 1.0.0"',
    flags: [
      { flag: "-a, --annotate", description: "Create a full annotated tag object" },
      { flag: "-m <msg>", description: "Tag message" },
      { flag: "-d, --delete", description: "Delete a tag" },
      { flag: "-n", description: "List with annotation text" },
    ],
    detail:
      "Tags do not move with new commits. Push them explicitly; an ordinary branch push does not include tags.",
    danger: "medium",
    related: ["git show", "git push"],
  },
  {
    command: "git reflog",
    category: "Recovery",
    summary: "Show where HEAD and branches have pointed.",
    syntax: "git reflog [show] [-n <count>]",
    example: "git reflog -n 10",
    flags: [
      { flag: "-n <count>", description: "Limit entries" },
      { flag: "HEAD@{n}", description: "Reference an earlier HEAD position" },
    ],
    detail:
      "The reflog is a local safety net for resets, rebases, and detached HEAD mistakes. It is not pushed and eventually expires.",
    danger: "low",
    related: ["git reset", "git log", "git bisect"],
  },
  {
    command: "git bisect",
    category: "Recovery",
    summary: "Binary-search history to find the first bad commit.",
    syntax: "git bisect start [bad] [good]",
    example: "git bisect start HEAD v1.0.0",
    flags: [
      { flag: "good <commit>", description: "Mark a known good commit" },
      { flag: "bad [commit]", description: "Mark a known bad commit" },
      { flag: "skip", description: "Skip an untestable commit" },
      { flag: "reset", description: "End the session" },
    ],
    detail:
      "Each good or bad answer halves the remaining range, so finding a regression among 1,000 commits takes about ten tests.",
    danger: "low",
    related: ["git log", "git reflog"],
  },
  {
    command: "git config",
    category: "Setup",
    summary: "Read or write repository and user configuration.",
    syntax: "git config [--list] <key> [value]",
    example: 'git config user.name "Maya Chen"',
    flags: [
      { flag: "--global", description: "Write the user-level config" },
      { flag: "--list", description: "Show all settings" },
      { flag: "alias.<name>", description: "Define a command alias" },
    ],
    detail:
      "Configuration layers: system, global, and local. The most specific layer wins, which is why a repository can override your identity.",
    danger: "low",
    related: ["git init", "git commit"],
  },
  {
    command: "git rev-parse",
    category: "Inspection",
    summary: "Resolve a revision name to a full hash.",
    syntax: "git rev-parse [--short] <rev>",
    example: "git rev-parse --short HEAD",
    flags: [
      { flag: "--short", description: "Abbreviate the hash" },
      { flag: "--verify", description: "Fail if the revision does not resolve" },
    ],
    detail:
      "Useful in scripts to turn HEAD, branch names, or expressions like HEAD~2 into a stable object id.",
    danger: "low",
    related: ["git log", "git show"],
  },
  {
    command: "git ls-files",
    category: "Inspection",
    summary: "List paths recorded in the index.",
    syntax: "git ls-files [--others] [--ignored]",
    example: "git ls-files --others",
    flags: [
      { flag: "--others", description: "List untracked files" },
      { flag: "--ignored", description: "List ignored files" },
    ],
    detail:
      "Shows exactly what the index contains. With --others it becomes a clean way to enumerate untracked files.",
    danger: "low",
    related: ["git status", "git add"],
  },
];
