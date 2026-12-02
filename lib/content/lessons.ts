export type LessonTrack = "foundations" | "collaboration" | "recovery" | "expert";

export interface LessonCommand {
  command: string;
  description: string;
}

export interface LessonSection {
  title: string;
  body: string[];
  commands?: LessonCommand[];
  callout?: { title: string; body: string; tone?: "accent" | "info" | "warning" };
}

export interface LessonQuiz {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

export interface Lesson {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  track: LessonTrack;
  level: "Beginner" | "Intermediate" | "Advanced";
  minutes: number;
  icon: "git" | "commit" | "branch" | "merge" | "rewind" | "cloud" | "stash" | "tag" | "clock" | "search";
  objectives: string[];
  sections: LessonSection[];
  quiz: LessonQuiz;
  practice: string[];
}

export const lessons: Lesson[] = [
  {
    id: "lesson-mental-model",
    slug: "git-mental-model",
    title: "The three trees of Git",
    subtitle: "Working tree, index, and HEAD",
    description:
      "Understand the mental model that makes every Git command predictable: three snapshots that move independently.",
    track: "foundations",
    level: "Beginner",
    minutes: 8,
    icon: "git",
    objectives: [
      "Name the three trees Git compares",
      "Explain what staging actually does",
      "Predict which command moves which snapshot",
    ],
    sections: [
      {
        title: "Git stores snapshots, not diffs",
        body: [
          "A commit is a complete snapshot of your project at one moment, plus metadata: author, timestamp, message, and pointers to parent commits. Git computes diffs on demand when you ask to see them.",
          "Because snapshots are content-addressed, identical content always produces the same object hash. That is why branches are cheap: a branch is only a 40-character pointer to a commit.",
        ],
      },
      {
        title: "The working tree",
        body: [
          "The working tree is the ordinary folder on disk — the files you edit in your editor. Git does not automatically record changes here. A file can be modified in the working tree and still be completely absent from the next commit.",
          "Untracked files live only in the working tree. Git does not know their history yet, which is why `git status` lists them separately.",
        ],
      },
      {
        title: "The index (staging area)",
        body: [
          "The index is the proposed next commit. `git add` copies content from the working tree into the index. `git diff` compares the index with the working tree; `git diff --staged` compares the index with HEAD.",
          "This extra step exists so you can commit a deliberate subset of your edits instead of everything on disk. It also lets merge and rebase stage resolutions before a commit is created.",
        ],
        commands: [
          { command: "git status", description: "Compare HEAD, index, and working tree" },
          { command: "git diff", description: "Working tree versus index" },
          { command: "git diff --staged", description: "Index versus HEAD" },
        ],
      },
      {
        title: "HEAD is a moving reference",
        body: [
          "HEAD normally points at a branch, and the branch points at a commit. When you commit, Git creates a new commit whose parent is the old branch tip, then moves the branch pointer forward. HEAD itself stays attached to the branch name.",
          "That indirection is why `git switch` only needs to rewrite one ref and refresh files. It is also why a detached HEAD — HEAD pointing directly at a commit — can create commits that no branch remembers.",
        ],
        callout: {
          title: "The mental checklist",
          body: "Before any command, ask: which of the three trees does it read, and which does it write? Most Git confusion disappears when you can answer that.",
          tone: "accent",
        },
      },
    ],
    quiz: {
      question: "You edit a file but do not run git add. Where does the change exist?",
      options: [
        "Only in the working tree",
        "Only in the index",
        "In HEAD and the index",
        "In the commit object",
      ],
      answer: 0,
      explanation:
        "Edits start in the working tree. The index still holds the last staged version until you run git add.",
    },
    practice: ["git status", "git diff", "git add .", "git diff --staged"],
  },
  {
    id: "lesson-first-commit",
    slug: "first-commit",
    title: "Your first repository",
    subtitle: "init, add, commit, log",
    description:
      "Create a repository from scratch and make a commit you can inspect down to its hash.",
    track: "foundations",
    level: "Beginner",
    minutes: 10,
    icon: "commit",
    objectives: [
      "Initialize a repository and read the first status",
      "Stage a deliberate set of files",
      "Inspect a commit with log and show",
    ],
    sections: [
      {
        title: "Start with init",
        body: [
          "`git init` creates the hidden `.git` directory. It does not create a commit, and on a brand-new repository HEAD points at an unborn branch — usually `main`.",
          "The first commit is special because it has no parent. Once it exists, the branch name becomes a real pointer to that commit.",
        ],
        commands: [
          { command: "git init", description: "Create .git and set up the default branch" },
          { command: "git status", description: "See untracked files and the unborn branch" },
        ],
      },
      {
        title: "Stage and commit",
        body: [
          "Staging copies file contents into the index. A commit then records the index as a tree, attaches metadata, and produces a hash.",
          "The hash depends on the tree, parent commits, author, timestamp, and message. Change any input and you get a different commit — which is why rebasing rewrites history.",
        ],
        commands: [
          { command: 'git add README.md src/', description: "Stage selected paths" },
          { command: 'git commit -m "feat: scaffold the app"', description: "Commit the index with a message" },
        ],
      },
      {
        title: "Read your history",
        body: [
          "`git log` walks parent pointers backwards from HEAD. `--oneline` compresses each entry; `--graph` adds a simplified topology; `--stat` summarises files changed.",
          "`git show <commit>` prints one object. For a commit that means metadata, message, and the diff against its first parent.",
        ],
        commands: [
          { command: "git log --oneline --graph", description: "Compact history with topology" },
          { command: "git show HEAD --stat", description: "Inspect the latest commit" },
        ],
        callout: {
          title: "Commit messages are for humans",
          body: "Use a short imperative subject, then a blank line and a body explaining why. The subject is what teammates see in logs and pull requests.",
          tone: "info",
        },
      },
    ],
    quiz: {
      question: "What does a commit hash identify?",
      options: [
        "The file you edited most recently",
        "A complete snapshot plus metadata and parents",
        "The branch name",
        "Only the commit message",
      ],
      answer: 1,
      explanation:
        "A commit object includes its tree, parents, author, timestamp, and message. The hash is computed from all of it.",
    },
    practice: ['git commit -m "chore: practice commit"', "git log --oneline --graph", "git show HEAD"],
  },
  {
    id: "lesson-branching",
    slug: "branching",
    title: "Branches are pointers",
    subtitle: "switch, create, compare, delete",
    description:
      "Build a feature branch, move between lines of work, and understand why switching rewrites files.",
    track: "foundations",
    level: "Beginner",
    minutes: 12,
    icon: "branch",
    objectives: [
      "Create and switch branches without duplicating history",
      "Explain HEAD in attached and detached states",
      "Compare branches before merging",
    ],
    sections: [
      {
        title: "Create a branch at the current commit",
        body: [
          "`git switch -c feature/login` creates a new ref at HEAD and immediately checks it out. No files are copied and no history is duplicated; both refs initially point at the same commit.",
          "As you commit on the feature branch, only that ref moves. The original branch stays where it was, which is exactly what makes parallel work possible.",
        ],
        commands: [
          { command: "git switch -c feature/login", description: "Create and check out a branch" },
          { command: "git branch -vv", description: "List branches with upstream and subject" },
        ],
      },
      {
        title: "Switching updates the three trees",
        body: [
          "A branch switch updates HEAD, the index, and tracked working tree files to match the target commit. Untracked files are preserved.",
          "If your local edits would be overwritten, Git refuses the switch. Commit, stash, or discard the affected paths first — this protection prevents silent data loss.",
        ],
        callout: {
          title: "Detached HEAD",
          body: "`git switch --detach <commit>` points HEAD directly at a commit. You can inspect and even commit, but create a branch before leaving or the new commit may become hard to find.",
          tone: "warning",
        },
      },
      {
        title: "Compare before you integrate",
        body: [
          "`git log main..feature` lists commits reachable from feature but not main. `git diff main...feature` compares feature against the merge base, which is usually what a pull request shows.",
          "Three dots matter: two dots compare the two tips directly; three dots compare the feature tip with the point where the branches diverged.",
        ],
        commands: [
          { command: "git log --oneline main..feature", description: "Commits unique to feature" },
          { command: "git diff main...feature", description: "Diff from the merge base" },
        ],
      },
    ],
    quiz: {
      question: "Creating a branch copies which of the following?",
      options: [
        "All tracked files",
        "The full commit history",
        "Nothing — it only writes a new ref",
        "The index and working tree",
      ],
      answer: 2,
      explanation:
        "A branch is a pointer to a commit. Creating one is effectively free and does not copy objects.",
    },
    practice: ["git switch -c practice/branch", "git branch -vv", "git log --oneline --all --graph"],
  },
  {
    id: "lesson-merge-conflicts",
    slug: "merge-and-conflicts",
    title: "Merging and resolving conflicts",
    subtitle: "merge base, three-way merge, resolution",
    description:
      "Understand how Git combines histories and how to resolve the conflicts it cannot decide for you.",
    track: "collaboration",
    level: "Intermediate",
    minutes: 15,
    icon: "merge",
    objectives: [
      "Explain the role of the merge base",
      "Distinguish fast-forward from a merge commit",
      "Resolve conflict markers and complete the merge",
    ],
    sections: [
      {
        title: "Fast-forward versus merge commit",
        body: [
          "If the target branch is a direct descendant of your current branch, Git can simply move your branch pointer forward. That is a fast-forward: no merge commit, no new history.",
          "When both branches have new commits, Git finds their best common ancestor — the merge base — and performs a three-way merge using base, ours, and theirs. The result is a commit with two parents.",
        ],
        commands: [
          { command: "git merge --ff-only feature", description: "Refuse anything but a fast-forward" },
          { command: "git merge feature", description: "Merge and create a commit if needed" },
          { command: "git merge-base main feature", description: "Print the common ancestor" },
        ],
      },
      {
        title: "Why conflicts happen",
        body: [
          "A conflict means both sides changed the same region since the merge base, and Git will not guess which version wins. It writes markers into the working tree and pauses the operation.",
          "The markers are ordinary text: `<<<<<<<` ours, `=======` separator, `>>>>>>>` theirs. You can edit the file directly or pick one side, then stage the result.",
        ],
        callout: {
          title: "A conflict is a question, not an error",
          body: "Git is asking which intent should survive. Read both sides, combine them deliberately, then run git add to mark the path resolved.",
          tone: "warning",
        },
      },
      {
        title: "Finish or abort",
        body: [
          "After every conflicted path is staged, `git commit` concludes the merge. Git pre-fills a merge message; keep it or improve it.",
          "`git merge --abort` restores the snapshot from before the merge began. It is safe to use while you are still deciding, but it discards resolutions you have already staged.",
        ],
        commands: [
          { command: "git add <resolved-file>", description: "Mark a conflict resolved" },
          { command: 'git commit -m "merge: combine feature"', description: "Conclude the merge" },
          { command: "git merge --abort", description: "Restore the pre-merge state" },
        ],
      },
    ],
    quiz: {
      question: "What does Git use as the reference snapshot in a three-way merge?",
      options: ["HEAD", "The remote branch", "The merge base", "The index"],
      answer: 2,
      explanation:
        "The merge base is the best common ancestor. Git compares both tips against it to decide which changes are new on each side.",
    },
    practice: ["git merge-base main feature/task-filters", "git status", "git log --oneline --graph --all"],
  },
  {
    id: "lesson-rewriting",
    slug: "reset-rebase-revert",
    title: "Reset, rebase, revert",
    subtitle: "Three ways to change history",
    description:
      "Choose the right history tool: move a pointer, replay commits, or append an inverse commit.",
    track: "recovery",
    level: "Intermediate",
    minutes: 16,
    icon: "rewind",
    objectives: [
      "Contrast soft, mixed, and hard reset",
      "Explain when rebase is safe",
      "Revert commits on shared branches",
    ],
    sections: [
      {
        title: "Reset moves the branch pointer",
        body: [
          "`git reset --soft <commit>` moves HEAD but leaves index and working tree alone, so the difference becomes staged. `--mixed` also rewrites the index. `--hard` overwrites both index and tracked working tree.",
          "Reset is a local history rewrite. On a shared branch it forces everyone else to reconcile diverged history, so prefer revert for anything already pushed.",
        ],
        commands: [
          { command: "git reset --soft HEAD~1", description: "Undo the commit, keep changes staged" },
          { command: "git reset HEAD~1", description: "Uncommit and unstage, keep files" },
          { command: "git reset --hard HEAD~1", description: "Discard the commit and local changes" },
        ],
      },
      {
        title: "Rebase replays commits",
        body: [
          "Rebase finds the commits unique to your branch, resets to the new base, then replays each commit as a new commit. Hashes change because the parent changed.",
          "The result is linear history that is easier to review. The trade-off is that you must not rebase commits other people already depend on unless the team agrees.",
        ],
        commands: [
          { command: "git rebase main", description: "Replay the current branch on main" },
          { command: "git rebase -i HEAD~3", description: "Reorder, squash, or drop commits" },
          { command: "git rebase --abort", description: "Return to the pre-rebase state" },
        ],
        callout: {
          title: "Interactive rebase is a plan",
          body: "Git opens a todo list: pick keeps a commit, squash folds it into the previous one, drop removes it. Nothing is rewritten until you confirm the plan.",
          tone: "info",
        },
      },
      {
        title: "Revert appends an inverse",
        body: [
          "`git revert <commit>` computes the inverse of that commit's diff and records a new commit. History is preserved, so it is safe on main and other shared branches.",
          "Revert can conflict if later commits changed the same lines. Resolve exactly as with a merge, then continue.",
        ],
        commands: [
          { command: "git revert HEAD", description: "Create a commit that undoes the latest commit" },
          { command: "git revert --continue", description: "Finish after resolving a revert conflict" },
        ],
      },
    ],
    quiz: {
      question: "A commit is already pushed to main and breaks the build. What is the safest fix?",
      options: [
        "git reset --hard and force-push",
        "git revert the commit and push the revert",
        "Delete the branch",
        "Rewrite history with interactive rebase",
      ],
      answer: 1,
      explanation:
        "Revert adds a new commit, so collaborators can pull normally. Force-pushing rewritten history breaks everyone who already has the old commits.",
    },
    practice: ["git log --oneline", "git reset --soft HEAD~1", "git reflog"],
  },
  {
    id: "lesson-remotes",
    slug: "remotes-and-collaboration",
    title: "Remotes without fear",
    subtitle: "fetch, pull, push, divergence",
    description:
      "Understand remote-tracking refs and what to do when your push is rejected.",
    track: "collaboration",
    level: "Intermediate",
    minutes: 14,
    icon: "cloud",
    objectives: [
      "Explain what fetch changes and what it does not",
      "Choose between merge and rebase for pull",
      "Recover from a non-fast-forward rejection",
    ],
    sections: [
      {
        title: "Remote-tracking refs are local",
        body: [
          "`origin/main` is a local ref that records the last known position of the remote branch. Fetch updates that ref and downloads objects; it never edits your working tree or local branches.",
          "This separation lets you inspect incoming work before integrating it. `git log HEAD..origin/main --oneline` shows what you are missing.",
        ],
        commands: [
          { command: "git fetch origin", description: "Download objects, update origin/* refs" },
          { command: "git log HEAD..origin/main --oneline", description: "See incoming commits" },
        ],
      },
      {
        title: "Pull is fetch plus integration",
        body: [
          "`git pull` fetches, then merges (the default) or rebases the current branch onto the remote-tracking branch. A merge preserves both histories; a rebase produces a linear sequence of new commits.",
          "Choose rebase for a private feature branch, merge for shared branches where preserving context matters. Teams can set `pull.rebase` as a default.",
        ],
        commands: [
          { command: "git pull --rebase", description: "Fetch and replay local commits" },
          { command: "git pull --no-rebase", description: "Fetch and create a merge commit" },
        ],
      },
      {
        title: "When push is rejected",
        body: [
          "A push is a fast-forward update of the remote ref. If the remote contains commits you do not have, Git refuses rather than discarding them.",
          "The fix is to fetch and integrate, then push again. Force-pushing is appropriate only when you intentionally replace history and have coordinated with everyone affected.",
        ],
        callout: {
          title: "Read the rejection",
          body: "non-fast-forward means the remote moved. It is not an authentication problem and not corruption. Integrate first.",
          tone: "warning",
        },
      },
    ],
    quiz: {
      question: "After git fetch, what changed?",
      options: [
        "Your working tree matches the remote",
        "Your local branches moved to the remote tips",
        "Remote-tracking refs and the object database",
        "HEAD detached",
      ],
      answer: 2,
      explanation:
        "Fetch only downloads objects and updates remote-tracking refs such as origin/main. Local branches and files are untouched.",
    },
    practice: ["git fetch origin", "git status", "git log --oneline --all --graph"],
  },
  {
    id: "lesson-stash",
    slug: "stash-and-context",
    title: "Stash and context switching",
    subtitle: "Save work without committing",
    description:
      "Park unfinished edits safely, switch context, and restore them — including untracked files.",
    track: "recovery",
    level: "Intermediate",
    minutes: 10,
    icon: "stash",
    objectives: [
      "Stash tracked and untracked changes",
      "Apply or pop a stash safely",
      "Recognise when a stash conflicts",
    ],
    sections: [
      {
        title: "What a stash records",
        body: [
          "A stash stores your current index and working tree as a special commit-like entry, then resets both to HEAD. By default untracked files are left alone; `-u` includes them.",
          "Stashes are a stack. `stash@{0}` is the newest, and `git stash list` shows messages and branches so you can find an older entry.",
        ],
        commands: [
          { command: 'git stash push -u -m "wip: filter UI"', description: "Stash tracked and untracked changes" },
          { command: "git stash list", description: "Show the stash stack" },
        ],
      },
      {
        title: "Apply versus pop",
        body: [
          "`git stash apply` restores the changes and keeps the stash. `git stash pop` restores them and drops the entry on success. Apply first when the restoration might conflict.",
          "Stash apply is a three-way merge between the stash base, your current tree, and the stashed tree. If the same lines changed, you get conflict markers and the stash is kept.",
        ],
        commands: [
          { command: "git stash apply", description: "Restore and keep the entry" },
          { command: "git stash pop", description: "Restore and drop if clean" },
          { command: "git stash show -p", description: "Inspect the stashed diff" },
        ],
        callout: {
          title: "Stash is not a backup",
          body: "Stashes can be dropped, conflicts can block a pop, and they are local. For work you must not lose, commit it to a temporary branch.",
          tone: "warning",
        },
      },
      {
        title: "Clean up the stack",
        body: [
          "Drop entries you no longer need with `git stash drop stash@{n}`, or clear the stack with `git stash clear`. Dropped stashes are much harder to recover than commits.",
        ],
      },
    ],
    quiz: {
      question: "Which command includes untracked files in a stash?",
      options: ["git stash", "git stash -u", "git stash --tracked", "git stash apply"],
      answer: 1,
      explanation:
        "The -u (or --include-untracked) flag records untracked files too. Without it those files stay in the working tree.",
    },
    practice: ["git stash push -u -m \"practice stash\"", "git stash list", "git stash pop"],
  },
  {
    id: "lesson-tags",
    slug: "tags-and-releases",
    title: "Tags and releases",
    subtitle: "Mark a commit permanently",
    description:
      "Create lightweight and annotated tags, push them, and understand why release tags matter.",
    track: "collaboration",
    level: "Intermediate",
    minutes: 9,
    icon: "tag",
    objectives: [
      "Create lightweight and annotated tags",
      "Push tags to a remote",
      "Check out a tag without moving it",
    ],
    sections: [
      {
        title: "Tags do not move",
        body: [
          "A tag is a static ref to a commit. Unlike a branch, it does not advance when new commits arrive, which makes it suitable for marking releases.",
          "A lightweight tag is just a ref. An annotated tag is a full object with a tagger, date, message, and optional signature. Releases should use annotated tags.",
        ],
        commands: [
          { command: "git tag v1.0.0", description: "Create a lightweight tag at HEAD" },
          { command: 'git tag -a v1.0.0 -m "Release 1.0.0"', description: "Create an annotated tag" },
          { command: "git tag -n", description: "List tags with annotations" },
        ],
      },
      {
        title: "Push tags explicitly",
        body: [
          "Tags are not included in an ordinary `git push`. Push one tag by name, or all tags at once. This is a common release mistake: the commit arrives but the version tag does not.",
        ],
        commands: [
          { command: "git push origin v1.0.0", description: "Push a single tag" },
          { command: "git push --tags", description: "Push all tags" },
        ],
        callout: {
          title: "Moving a published tag",
          body: "Force-moving a tag that others have fetched creates two different objects with the same name. Prefer a new version tag.",
          tone: "warning",
        },
      },
      {
        title: "Inspect a release",
        body: [
          "`git show v1.0.0` prints an annotated tag object and the commit it points at. `git checkout v1.0.0` detaches HEAD, which is ideal for building or testing an exact release.",
        ],
      },
    ],
    quiz: {
      question: "Which command pushes a single tag named v2.1.0?",
      options: ["git push origin main", "git push origin v2.1.0", "git push --all", "git tag --push"],
      answer: 1,
      explanation:
        "Tags are pushed by name, or with --tags. A normal branch push does not include tags.",
    },
    practice: ["git tag -n", "git show v1.0.0", "git branch --all"],
  },
  {
    id: "lesson-reflog",
    slug: "reflog-and-recovery",
    title: "Reflog: Git's safety net",
    subtitle: "Recover almost anything local",
    description:
      "Use the reflog to find commits after a reset, rebase, or detached HEAD mistake.",
    track: "recovery",
    level: "Advanced",
    minutes: 12,
    icon: "clock",
    objectives: [
      "Read reflog entries and HEAD@{n} syntax",
      "Recover a commit after a hard reset",
      "Understand what the reflog cannot recover",
    ],
    sections: [
      {
        title: "Every movement is logged",
        body: [
          "The reflog records where HEAD and branch refs have pointed, with a timestamp and reason: commit, checkout, reset, rebase, merge, and so on. It is local and is not pushed.",
          "`HEAD@{1}` means where HEAD pointed one move ago. Because entries shift as new operations happen, read the list rather than assuming a number stays valid.",
        ],
        commands: [
          { command: "git reflog", description: "Show recent HEAD movements" },
          { command: "git show HEAD@{1}", description: "Inspect the previous position" },
        ],
      },
      {
        title: "Recover after a hard reset",
        body: [
          "If a reset moved your branch away from commits, find the old tip in the reflog, then either reset the branch back to it or create a branch there. Creating a branch first is the careful move.",
          "The commits themselves still exist because the reflog keeps them reachable. Garbage collection eventually removes unreachable objects, so recover promptly.",
        ],
        commands: [
          { command: "git reflog", description: "Find the lost commit hash" },
          { command: "git branch rescue <hash>", description: "Anchor the commit with a branch" },
          { command: "git reset --hard <hash>", description: "Move the current branch back" },
        ],
        callout: {
          title: "Reflog is local only",
          body: "It cannot recover a commit you never created locally, and it does not help after the repository is deleted. Push important work.",
          tone: "warning",
        },
      },
      {
        title: "Bisect: find the breaking commit",
        body: [
          "`git bisect` performs a binary search through history. Mark a known good and bad commit, test the midpoint, and repeat. Each answer halves the remaining range.",
          "The engine pauses on a detached commit for each step and reports the first bad commit when the range collapses.",
        ],
        commands: [
          { command: "git bisect start", description: "Begin a bisect session" },
          { command: "git bisect bad", description: "Mark the current commit bad" },
          { command: "git bisect good <hash>", description: "Mark a known good commit" },
          { command: "git bisect reset", description: "End the session and restore HEAD" },
        ],
      },
    ],
    quiz: {
      question: "You ran git reset --hard and lost a local commit. Where do you look first?",
      options: ["The remote", "The reflog", "git status", "The index"],
      answer: 1,
      explanation:
        "The reflog records the previous branch tip, so you can reset back or create a rescue branch at that hash.",
    },
    practice: ["git reflog", "git log --oneline --all --graph", "git status"],
  },
  {
    id: "lesson-workflows",
    slug: "team-workflows",
    title: "A workflow you can trust",
    subtitle: "Branches, reviews, and releases",
    description:
      "Put the commands together into a repeatable team workflow from issue to release.",
    track: "expert",
    level: "Advanced",
    minutes: 15,
    icon: "search",
    objectives: [
      "Plan a feature branch from an up-to-date main",
      "Prepare a clean pull request",
      "Tag and publish a release",
    ],
    sections: [
      {
        title: "Start from a clean base",
        body: [
          "Fetch, switch to main, and fast-forward before branching. Starting from stale history is the most common cause of painful conflicts later.",
          "Create a branch named for the change, not the person: `feature/task-filters` communicates intent and survives team changes.",
        ],
        commands: [
          { command: "git switch main", description: "Move to the integration branch" },
          { command: "git pull --ff-only", description: "Update without creating a merge" },
          { command: "git switch -c feature/task-filters", description: "Branch from the current tip" },
        ],
      },
      {
        title: "Commit for review",
        body: [
          "Keep commits focused and messages explanatory. Before opening a pull request, rebase onto the latest main, run tests, and inspect `git diff main...HEAD`.",
          "A reviewer should be able to understand the change from the diff and commit messages without asking what problem it solves.",
        ],
        commands: [
          { command: "git fetch origin", description: "Get the latest remote state" },
          { command: "git rebase origin/main", description: "Replay your commits on the latest base" },
          { command: "git push -u origin feature/task-filters", description: "Publish and set upstream" },
        ],
        callout: {
          title: "Review the diff, not just the files",
          body: "Three-dot diff shows what the pull request will add relative to the merge base. That is the change reviewers actually see.",
          tone: "info",
        },
      },
      {
        title: "Integrate and release",
        body: [
          "Merge only after checks pass and the branch is up to date with the target. Delete the remote feature branch once merged to keep the ref list honest.",
          "For a release, tag the exact commit that passed validation. Annotated tags carry a message and tagger; push them explicitly.",
        ],
        commands: [
          { command: "git switch main", description: "Return to the integration branch" },
          { command: "git merge --no-ff feature/task-filters", description: "Preserve the feature boundary" },
          { command: 'git tag -a v1.0.0 -m "Release 1.0.0"', description: "Mark the release" },
          { command: "git push origin main --tags", description: "Publish commits and tags" },
        ],
      },
    ],
    quiz: {
      question: "What is the main reason to fast-forward main before creating a feature branch?",
      options: [
        "It deletes old branches",
        "It starts the feature from the latest integrated code, reducing conflicts",
        "It creates a tag automatically",
        "It pushes the branch",
      ],
      answer: 1,
      explanation:
        "Branching from stale history means your work is based on an older tree, so integration later has more opportunities to conflict.",
    },
    practice: [
      "git fetch origin",
      "git log --oneline --all --graph",
      "git branch -vv",
      "git status",
    ],
  },
];

export const lessonTracks: { id: LessonTrack; label: string; description: string }[] = [
  {
    id: "foundations",
    label: "Foundations",
    description: "The object model, staging, commits, and branches.",
  },
  {
    id: "collaboration",
    label: "Collaboration",
    description: "Merging, remotes, reviews, and shared history.",
  },
  {
    id: "recovery",
    label: "Recovery",
    description: "Undo mistakes, stash context, and rescue lost work.",
  },
  {
    id: "expert",
    label: "Expert",
    description: "Release workflows and production-grade habits.",
  },
];

export function getLesson(slug: string): Lesson | undefined {
  return lessons.find((lesson) => lesson.slug === slug);
}

export function nextLesson(slug: string): Lesson | undefined {
  const index = lessons.findIndex((lesson) => lesson.slug === slug);
  return index >= 0 ? lessons[index + 1] : undefined;
}
