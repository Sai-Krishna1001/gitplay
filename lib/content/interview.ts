export interface InterviewQuestion {
  id: string;
  topic: string;
  difficulty: "Junior" | "Mid" | "Senior";
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

export const interviewQuestions: InterviewQuestion[] = [
  {
    id: "iq-three-trees",
    topic: "Mental model",
    difficulty: "Junior",
    question: "Which three states does `git status` compare?",
    options: [
      "Remote, local, and stash",
      "HEAD, the index, and the working tree",
      "Branch, tag, and commit",
      "Commits, trees, and blobs",
    ],
    answer: 1,
    explanation:
      "Status compares the last commit (HEAD), the staging area (index), and the files on disk (working tree).",
  },
  {
    id: "iq-index",
    topic: "Staging",
    difficulty: "Junior",
    question: "What exactly does `git add` do?",
    options: [
      "Commits the file immediately",
      "Uploads the file to the remote",
      "Copies working tree content into the index",
      "Creates a new branch",
    ],
    answer: 2,
    explanation:
      "Add copies content into the index. The next commit records the index, which is why you can stage a subset of edits.",
  },
  {
    id: "iq-detached",
    topic: "HEAD",
    difficulty: "Junior",
    question: "What is a detached HEAD?",
    options: [
      "HEAD points directly at a commit instead of a branch",
      "The repository is corrupted",
      "The remote branch was deleted",
      "You have no commits yet",
    ],
    answer: 0,
    explanation:
      "Detached HEAD means HEAD holds a commit hash rather than a branch ref. New commits are not anchored to a branch.",
  },
  {
    id: "iq-merge-base",
    topic: "Merging",
    difficulty: "Mid",
    question: "What role does the merge base play in a three-way merge?",
    options: [
      "It is the newest commit on main",
      "It is the best common ancestor used as the reference snapshot",
      "It is the remote-tracking branch",
      "It is the commit that will receive the merge",
    ],
    answer: 1,
    explanation:
      "Git compares both branch tips against their best common ancestor to determine which changes are unique to each side.",
  },
  {
    id: "iq-ff",
    topic: "Merging",
    difficulty: "Junior",
    question: "When can Git perform a fast-forward merge?",
    options: [
      "Whenever both branches have new commits",
      "When the current branch is a direct ancestor of the target",
      "Only with --no-ff",
      "Only after a rebase",
    ],
    answer: 1,
    explanation:
      "A fast-forward simply moves the branch pointer because there is no divergence — the target already contains the current tip.",
  },
  {
    id: "iq-rebase-safety",
    topic: "Rewriting history",
    difficulty: "Senior",
    question: "Why should you avoid rebasing a branch other people have pulled?",
    options: [
      "Rebase deletes the branch",
      "It creates merge conflicts automatically",
      "It rewrites commit hashes, forcing everyone to reconcile diverged history",
      "It removes the remote",
    ],
    answer: 2,
    explanation:
      "Rebase replays commits onto a new parent, producing new hashes. Anyone with the old commits now has a diverged history.",
  },
  {
    id: "iq-revert-reset",
    topic: "Recovery",
    difficulty: "Mid",
    question: "A bad commit is already on shared main. What is the safest remedy?",
    options: [
      "git reset --hard and force-push",
      "git revert the commit and push the revert",
      "git clean -fd",
      "Delete the branch and re-clone",
    ],
    answer: 1,
    explanation:
      "Revert appends an inverse commit, so collaborators can pull normally. Force-pushing rewritten history breaks their clones.",
  },
  {
    id: "iq-reset-modes",
    topic: "Recovery",
    difficulty: "Mid",
    question: "Which reset mode moves HEAD only, leaving the index and working tree untouched?",
    options: ["--soft", "--mixed", "--hard", "--keep"],
    answer: 0,
    explanation:
      "Soft reset moves the branch pointer. The difference remains staged because the index still holds the newer snapshot.",
  },
  {
    id: "iq-reflog",
    topic: "Recovery",
    difficulty: "Mid",
    question: "Where do you look first after an accidental `git reset --hard`?",
    options: ["The remote", "The reflog", "git status", ".gitignore"],
    answer: 1,
    explanation:
      "The reflog records previous HEAD positions, so the lost commit hash can be found and anchored with a branch or reset.",
  },
  {
    id: "iq-fetch",
    topic: "Remotes",
    difficulty: "Junior",
    question: "What does `git fetch` change?",
    options: [
      "Your working tree",
      "Your local branches",
      "Remote-tracking refs and downloaded objects",
      "HEAD",
    ],
    answer: 2,
    explanation:
      "Fetch downloads objects and updates refs such as origin/main. Local branches and files stay exactly as they were.",
  },
  {
    id: "iq-push-reject",
    topic: "Remotes",
    difficulty: "Mid",
    question: "A push is rejected as non-fast-forward. What does that mean?",
    options: [
      "Authentication failed",
      "The remote has commits you do not have locally",
      "The branch does not exist remotely",
      "The repository is corrupt",
    ],
    answer: 1,
    explanation:
      "The remote ref moved ahead. Fetch and integrate the remote commits, then push again — force only if you intend to replace history.",
  },
  {
    id: "iq-pull-rebase",
    topic: "Remotes",
    difficulty: "Mid",
    question: "Which command fetches and replays your local commits on top of the remote tip?",
    options: ["git pull --no-rebase", "git fetch --tags", "git pull --rebase", "git merge --ff-only"],
    answer: 2,
    explanation:
      "Pull --rebase fetches, then rebases your local commits onto the updated remote-tracking branch, keeping history linear.",
  },
  {
    id: "iq-conflict",
    topic: "Conflicts",
    difficulty: "Mid",
    question: "After editing a conflicted file, how do you tell Git the conflict is resolved?",
    options: ["git commit --amend", "git add the file", "git merge --abort", "git checkout --ours"],
    answer: 1,
    explanation:
      "Staging the resolved path clears its conflicted state. Then commit (or continue the rebase/cherry-pick) to finish.",
  },
  {
    id: "iq-cherry-pick",
    topic: "History",
    difficulty: "Mid",
    question: "What does `git cherry-pick <commit>` create?",
    options: [
      "A merge commit with two parents",
      "A branch at that commit",
      "A new commit applying that commit's change onto the current HEAD",
      "A tag",
    ],
    answer: 2,
    explanation:
      "Cherry-pick computes the diff from the chosen commit's parent and applies it here, producing a new commit with a new hash.",
  },
  {
    id: "iq-interactive",
    topic: "History",
    difficulty: "Senior",
    question: "In an interactive rebase todo list, what does `squash` do?",
    options: [
      "Deletes the commit",
      "Folds the commit into the previous one and combines messages",
      "Reorders the commit to the top",
      "Pushes the commit immediately",
    ],
    answer: 1,
    explanation:
      "Squash (or fixup, which discards the message) merges the commit into its predecessor, reducing history noise.",
  },
  {
    id: "iq-bisect",
    topic: "Debugging",
    difficulty: "Senior",
    question: "Why is `git bisect` efficient for finding a regression?",
    options: [
      "It reads the reflog",
      "It binary-searches the commit range, halving it at each step",
      "It reruns CI automatically",
      "It compares branches alphabetically",
    ],
    answer: 1,
    explanation:
      "Each good/bad answer halves the remaining candidates, so 1,000 commits need roughly ten tests.",
  },
  {
    id: "iq-tags",
    topic: "Releases",
    difficulty: "Junior",
    question: "Why does an ordinary `git push` often miss a new release tag?",
    options: [
      "Tags are local-only and cannot be pushed",
      "Tags must be pushed explicitly by name or with --tags",
      "Tags are deleted after commit",
      "Only annotated tags can be pushed",
    ],
    answer: 1,
    explanation:
      "A branch push transfers commits and the branch ref, not tags. Push the tag by name or use git push --tags.",
  },
  {
    id: "iq-stash",
    topic: "Context switching",
    difficulty: "Junior",
    question: "Which stash form includes untracked files?",
    options: ["git stash", "git stash -u", "git stash apply", "git stash drop"],
    answer: 1,
    explanation:
      "The -u (--include-untracked) flag records untracked files as part of the stash. Without it they remain in the working tree.",
  },
  {
    id: "iq-merge-commit",
    topic: "Merging",
    difficulty: "Junior",
    question: "How many parents does a merge commit have?",
    options: ["One", "Two or more", "Zero", "Exactly three"],
    answer: 1,
    explanation:
      "A merge commit has at least two parents: the branch you were on and the branch you merged. Octopus merges can have more.",
  },
  {
    id: "iq-three-dot",
    topic: "Reviewing",
    difficulty: "Senior",
    question: "What does `git diff main...feature` compare?",
    options: [
      "The two tips directly",
      "The feature tip against the merge base",
      "Every commit on both branches",
      "The index against the working tree",
    ],
    answer: 1,
    explanation:
      "Three-dot diff uses the merge base, which shows exactly the changes the feature branch would add — the usual pull request view.",
  },
];

export function pickInterviewQuestions(count: number, seed = Date.now()): InterviewQuestion[] {
  const pool = [...interviewQuestions];
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length));
}
