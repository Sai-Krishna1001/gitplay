import { getStatus, headCommitHash, isAncestor } from "@/lib/git-engine/repository";
import {
  MISSION_DEVELOPER,
  commitAs,
  hasCommitMatching,
  mergeCommitOn,
  removeAs,
  repoFor,
  runAs,
  syncMain,
  writeAs,
  type Mission,
} from "./missions";

function repo(sim: Parameters<Mission["prepare"]>[0]) {
  return repoFor(sim, MISSION_DEVELOPER);
}

export const challenges: Mission[] = [
  {
    id: "challenge-first-commit",
    slug: "first-commit",
    title: "Fresh repository, first commit",
    subtitle: "init, stage, commit, verify",
    category: "Fundamentals",
    difficulty: "Starter",
    minutes: 4,
    description:
      "Create a repository from nothing, stage exactly one file, and produce a commit whose hash you can resolve.",
    context:
      "The workspace starts with no repository at all. Create one, add README.md, and make the first commit.",
    objective: "Initialise a repository, commit README.md with any message, and leave HEAD on main.",
    prepare: () => {},
    checks: [
      {
        id: "initialized",
        label: "A repository exists on main",
        check: (sim) => repo(sim).initialized && Boolean(repo(sim).branches.main),
        hint: "git init creates the repository; the first commit creates the branch.",
      },
      {
        id: "readme-committed",
        label: "README.md is tracked in the latest commit",
        check: (sim) => {
          const head = headCommitHash(repo(sim));
          return Boolean(head && repo(sim).commits[head]?.files["README.md"] !== undefined);
        },
        hint: "Write a README.md, run git add README.md, then git commit -m \"...\".",
      },
      {
        id: "clean",
        label: "The working tree is clean",
        check: (sim) => getStatus(repo(sim)).clean,
      },
    ],
    hints: [
      "git init",
      "Create README.md in the editor or with echo '# TaskFlow' > README.md.",
      "git add README.md && git commit -m \"docs: add readme\"",
    ],
    solution: [
      { command: "git init", note: "Create the repository." },
      { command: "echo '# TaskFlow' > README.md", note: "Create a file." },
      { command: "git add README.md", note: "Stage it." },
      { command: 'git commit -m "docs: add readme"', note: "Record the first commit." },
    ],
  },
  {
    id: "challenge-feature-branch",
    slug: "feature-branch-flow",
    title: "Branch, commit, merge",
    subtitle: "A complete feature cycle",
    category: "Branching",
    difficulty: "Starter",
    minutes: 6,
    description:
      "Create a feature branch, add a file on it, and merge it back into main without losing either history.",
    context: "Main is checked out and clean. The team wants feature/notes merged with a merge commit.",
    objective:
      "Create feature/notes, add docs/notes.md with a commit, switch to main, and merge the branch with --no-ff.",
    prepare: () => {},
    checks: [
      {
        id: "feature-exists",
        label: "feature/notes exists",
        check: (sim) => Boolean(repo(sim).branches["feature/notes"]),
      },
      {
        id: "notes-commit",
        label: "docs/notes.md is in main history",
        check: (sim) => {
          const head = repo(sim).branches.main?.commit;
          if (!head) return false;
          const commit = repo(sim).commits[head];
          return commit?.files["docs/notes.md"] !== undefined;
        },
      },
      {
        id: "merge-commit",
        label: "main has a merge commit",
        check: (sim) => mergeCommitOn(repo(sim), "main"),
        hint: "git merge --no-ff feature/notes always creates a merge commit.",
      },
      {
        id: "clean",
        label: "The working tree is clean",
        check: (sim) => getStatus(repo(sim)).clean,
      },
    ],
    hints: [
      "git switch -c feature/notes",
      "Create docs/notes.md, then git add . and git commit.",
      "git switch main && git merge --no-ff feature/notes",
    ],
    solution: [
      { command: "git switch -c feature/notes", note: "Create the branch." },
      { command: "echo '# Notes' > docs/notes.md", note: "Add a file." },
      { command: "git add .", note: "Stage it." },
      { command: 'git commit -m "docs: add notes"', note: "Commit on the branch." },
      { command: "git switch main", note: "Return to main." },
      { command: "git merge --no-ff feature/notes", note: "Merge with a merge commit." },
    ],
  },
  {
    id: "challenge-undo-soft",
    slug: "soft-reset",
    title: "Uncommit without losing work",
    subtitle: "Soft reset and recommit",
    category: "Recovery",
    difficulty: "Intermediate",
    minutes: 5,
    description:
      "You committed too early. Undo the commit but keep every change staged so you can amend the message.",
    context: "Main contains a commit titled 'wip: broken'. Its changes must survive an uncommit.",
    objective:
      "Use a soft reset to remove the last commit, then create a new commit with a better message containing 'feat:'.",
    prepare: (sim) => {
      syncMain(sim);
      writeAs(sim, MISSION_DEVELOPER, "src/broken.ts", "export const broken = true;\n");
      commitAs(sim, MISSION_DEVELOPER, "wip: broken");
    },
    checks: [
      {
        id: "new-message",
        label: "HEAD is a feat: commit",
        check: (sim) => {
          const head = headCommitHash(repo(sim));
          return Boolean(head && /^feat:/i.test(repo(sim).commits[head]?.message ?? ""));
        },
        hint: "After git reset --soft HEAD~1 the changes stay staged: commit again immediately.",
      },
      {
        id: "wip-gone",
        label: "The wip: broken commit is no longer reachable from main",
        check: (sim) => !hasCommitMatching(repo(sim), (message) => message.startsWith("wip: broken")),
      },
      {
        id: "file-kept",
        label: "src/broken.ts is still in the commit",
        check: (sim) => {
          const head = headCommitHash(repo(sim));
          return Boolean(head && repo(sim).commits[head]?.files["src/broken.ts"] !== undefined);
        },
      },
      {
        id: "clean",
        label: "The working tree is clean",
        check: (sim) => getStatus(repo(sim)).clean,
      },
    ],
    hints: [
      "git reset --soft HEAD~1",
      'git commit -m "feat: add experimental flag"',
    ],
    solution: [
      { command: "git reset --soft HEAD~1", note: "Remove the commit, keep the index." },
      { command: 'git commit -m "feat: add experimental flag"', note: "Commit with a better message." },
    ],
  },
  {
    id: "challenge-cherry-pick",
    slug: "cherry-pick-a-fix",
    title: "Cherry-pick a hotfix",
    subtitle: "Copy one commit to another branch",
    category: "Recovery",
    difficulty: "Intermediate",
    minutes: 6,
    description:
      "A critical fix landed on a feature branch. Apply only that commit to main without merging the rest.",
    context:
      "feature/hotfix contains two commits: a fix and an unfinished experiment. Only the fix belongs on main.",
    objective:
      "Find the hash of the fix commit, switch to main, and cherry-pick only that commit. main must contain src/fix.ts.",
    prepare: (sim) => {
      syncMain(sim);
      runAs(sim, MISSION_DEVELOPER, "git switch -c feature/hotfix");
      writeAs(sim, MISSION_DEVELOPER, "src/fix.ts", "export const fixed = true;\n");
      commitAs(sim, MISSION_DEVELOPER, "fix: guard empty task titles");
      writeAs(sim, MISSION_DEVELOPER, "src/experiment.ts", "export const experiment = true;\n");
      commitAs(sim, MISSION_DEVELOPER, "wip: unfinished experiment");
      runAs(sim, MISSION_DEVELOPER, "git switch main");
    },
    checks: [
      {
        id: "fix-on-main",
        label: "main contains the fix commit message",
        check: (sim) => hasCommitMatching(repo(sim), (message) => /guard empty task titles/i.test(message)),
        hint: "git cherry-pick <hash> replays exactly one commit.",
      },
      {
        id: "fix-file",
        label: "src/fix.ts is in main's working tree",
        check: (sim) => (repo(sim).workingTree["src/fix.ts"] ?? "").includes("fixed"),
      },
      {
        id: "experiment-absent",
        label: "The unfinished experiment is not on main",
        check: (sim) => repo(sim).workingTree["src/experiment.ts"] === undefined,
        hint: "Do not merge the whole branch; cherry-pick only the fix.",
      },
      {
        id: "clean",
        label: "The working tree is clean",
        check: (sim) => getStatus(repo(sim)).clean,
      },
    ],
    hints: [
      "git log --oneline --all --graph",
      "git switch main",
      "git cherry-pick <hash-of-fix>",
    ],
    solution: [
      { command: "git log --oneline --all --graph", note: "Copy the fix commit hash." },
      { command: "git switch main", note: "Move to main." },
      { command: "git cherry-pick <fix-hash>", note: "Replay only the fix." },
    ],
  },
  {
    id: "challenge-rebase-squash",
    slug: "squash-with-rebase",
    title: "Squash a messy history",
    subtitle: "Interactive rebase, one clean commit",
    category: "History",
    difficulty: "Advanced",
    minutes: 8,
    description:
      "Three work-in-progress commits should become a single reviewable commit. Use the interactive rebase planner.",
    context:
      "feature/cleanup has commits 'wip 1', 'wip 2', and 'feat: finalize cleanup'. Squash the two wip commits into the feature commit, keeping the feature message.",
    objective:
      "Run an interactive rebase over the last three commits, mark the first two as squash, and leave one commit on the branch.",
    prepare: (sim) => {
      syncMain(sim);
      runAs(sim, MISSION_DEVELOPER, "git switch -c feature/cleanup");
      writeAs(sim, MISSION_DEVELOPER, "src/cleanup-a.ts", "export const a = 1;\n");
      commitAs(sim, MISSION_DEVELOPER, "wip 1");
      writeAs(sim, MISSION_DEVELOPER, "src/cleanup-b.ts", "export const b = 2;\n");
      commitAs(sim, MISSION_DEVELOPER, "wip 2");
      writeAs(sim, MISSION_DEVELOPER, "src/cleanup-c.ts", "export const c = 3;\n");
      commitAs(sim, MISSION_DEVELOPER, "feat: finalize cleanup");
    },
    checks: [
      {
        id: "wip-gone",
        label: "No wip commits are reachable from feature/cleanup",
        check: (sim) =>
          !hasCommitMatching(
            repo(sim),
            (message) => /^wip/i.test(message),
            repo(sim).branches["feature/cleanup"]?.commit,
          ),
        hint: "In the interactive rebase plan, mark the wip commits as squash.",
      },
      {
        id: "feature-tip",
        label: "The branch tip is the feature commit",
        check: (sim) => {
          const tip = repo(sim).branches["feature/cleanup"]?.commit;
          return Boolean(tip && /^feat: finalize cleanup/i.test(repo(sim).commits[tip]?.message ?? ""));
        },
      },
      {
        id: "files-intact",
        label: "All three files are present",
        check: (sim) => {
          const files = repo(sim).workingTree;
          return ["src/cleanup-a.ts", "src/cleanup-b.ts", "src/cleanup-c.ts"].every(
            (path) => files[path] !== undefined,
          );
        },
        hint: "Squashing must preserve every change.",
      },
      {
        id: "clean",
        label: "The working tree is clean and no rebase is active",
        check: (sim) => getStatus(repo(sim)).clean && repo(sim).rebaseState === null,
      },
    ],
    hints: [
      "Run git rebase -i HEAD~3 and the planner opens in the terminal panel.",
      "Keep the feature commit as pick, set the two wip commits to squash.",
      "Confirm the plan; the engine replays the squashed result.",
    ],
    solution: [
      { command: "git rebase -i HEAD~3", note: "Open the planner." },
      { command: "squash wip 1 + wip 2 into the feature commit", note: "Use the planner controls." },
      { command: "git log --oneline", note: "Verify one commit remains." },
    ],
  },
  {
    id: "challenge-conflict-both",
    slug: "conflict-keep-both",
    title: "Resolve a conflict by keeping both",
    subtitle: "Manual resolution beats guesswork",
    category: "Collaboration",
    difficulty: "Advanced",
    minutes: 9,
    description:
      "Two branches added different exports to the same module. This time both changes must survive the merge.",
    context:
      "feature/a adds formatDate, main adds parseDate, in the same src/date.ts. Keep both functions and remove the markers.",
    objective:
      "Merge feature/a into main, edit src/date.ts so both formatDate and parseDate exist, stage it, and conclude the merge.",
    prepare: (sim) => {
      syncMain(sim);
      runAs(sim, MISSION_DEVELOPER, "git switch -c feature/a");
      const base = "export const version = '1';\n";
      writeAs(sim, MISSION_DEVELOPER, "src/date.ts", `${base}export function formatDate(value: Date): string {\n  return value.toISOString();\n}\n`);
      commitAs(sim, MISSION_DEVELOPER, "feat: add formatDate");
      runAs(sim, MISSION_DEVELOPER, "git switch main");
      writeAs(sim, MISSION_DEVELOPER, "src/date.ts", `${base}export function parseDate(value: string): Date {\n  return new Date(value);\n}\n`);
      commitAs(sim, MISSION_DEVELOPER, "feat: add parseDate");
    },
    checks: [
      {
        id: "both-present",
        label: "Both formatDate and parseDate are present",
        check: (sim) => {
          const content = repo(sim).workingTree["src/date.ts"] ?? "";
          return content.includes("formatDate") && content.includes("parseDate");
        },
      },
      {
        id: "no-markers",
        label: "No conflict markers remain",
        check: (sim) => !(repo(sim).workingTree["src/date.ts"] ?? "").includes("<<<<<<<"),
      },
      {
        id: "merge-commit",
        label: "main has a merge commit",
        check: (sim) => mergeCommitOn(repo(sim), "main"),
      },
      {
        id: "clean",
        label: "The merge is complete",
        check: (sim) => repo(sim).mergeState === null && getStatus(repo(sim)).clean,
      },
    ],
    hints: [
      "git merge feature/a",
      "Open src/date.ts, keep both functions, delete the marker lines.",
      "git add src/date.ts && git commit -m \"merge: keep both date helpers\"",
    ],
    solution: [
      { command: "git merge feature/a", note: "Hit the conflict." },
      { command: "resolve src/date.ts with both functions", note: "Use the editor." },
      { command: "git add src/date.ts", note: "Mark resolved." },
      { command: 'git commit -m "merge: keep both date helpers"', note: "Finish the merge." },
    ],
  },
  {
    id: "challenge-tag-release",
    slug: "annotated-release",
    title: "Cut an annotated release",
    subtitle: "Tag, verify, publish",
    category: "Release",
    difficulty: "Intermediate",
    minutes: 5,
    description:
      "Main is ready. Create an annotated tag named v2.0.0 at HEAD, then push the tag to origin.",
    context: "The release commit is already on main and pushed. Only the tag is missing.",
    objective: "Create an annotated v2.0.0 tag with a message and push it to origin.",
    prepare: (sim) => {
      syncMain(sim);
    },
    checks: [
      {
        id: "tag-annotated",
        label: "v2.0.0 exists and is annotated",
        check: (sim) => repo(sim).tags["v2.0.0"]?.annotated === true,
        hint: "git tag -a v2.0.0 -m \"Release 2.0.0\"",
      },
      {
        id: "tag-at-head",
        label: "The tag points at main's tip",
        check: (sim) =>
          Boolean(
            repo(sim).tags["v2.0.0"]?.commit &&
              repo(sim).tags["v2.0.0"]?.commit === repo(sim).branches.main?.commit,
          ),
      },
      {
        id: "tag-pushed",
        label: "The tag is on origin",
        check: (sim) => sim.remote.tags["v2.0.0"] === repo(sim).tags["v2.0.0"]?.commit,
        hint: "git push origin v2.0.0",
      },
    ],
    hints: [
      "git tag -a v2.0.0 -m \"Release 2.0.0\"",
      "git push origin v2.0.0",
    ],
    solution: [
      { command: 'git tag -a v2.0.0 -m "Release 2.0.0"', note: "Create the annotated tag." },
      { command: "git push origin v2.0.0", note: "Publish it." },
    ],
  },
  {
    id: "challenge-reflog-branch",
    slug: "reflog-rescue-branch",
    title: "Rescue with a branch, not a reset",
    subtitle: "Anchor a lost commit",
    category: "Recovery",
    difficulty: "Expert",
    minutes: 7,
    description:
      "After a hard reset, recover the lost work on a new branch called rescue/analytics instead of moving main.",
    context: "main was hard-reset, dropping a commit that added src/analytics.ts. The reflog still knows the hash.",
    objective:
      "Create rescue/analytics at the lost commit and leave main where it is. The rescue branch must contain src/analytics.ts.",
    prepare: (sim) => {
      syncMain(sim);
      writeAs(sim, MISSION_DEVELOPER, "src/analytics.ts", "export function track(event: string): void {\n  console.log(event);\n}\n");
      commitAs(sim, MISSION_DEVELOPER, "feat: add analytics tracker");
      runAs(sim, MISSION_DEVELOPER, "git reset --hard HEAD~1");
    },
    checks: [
      {
        id: "rescue-branch",
        label: "rescue/analytics exists",
        check: (sim) => Boolean(repo(sim).branches["rescue/analytics"]),
        hint: "git branch rescue/analytics <hash>",
      },
      {
        id: "lost-file",
        label: "The rescue branch contains src/analytics.ts",
        check: (sim) => {
          const tip = repo(sim).branches["rescue/analytics"]?.commit;
          return Boolean(tip && repo(sim).commits[tip]?.files["src/analytics.ts"] !== undefined);
        },
      },
      {
        id: "main-unchanged",
        label: "main does not contain the analytics commit",
        check: (sim) => !hasCommitMatching(repo(sim), (message) => /analytics tracker/i.test(message)),
      },
    ],
    hints: [
      "git reflog",
      "git branch rescue/analytics HEAD@{1}",
      "git log --oneline --all --graph",
    ],
    solution: [
      { command: "git reflog", note: "Find the pre-reset entry." },
      { command: "git branch rescue/analytics HEAD@{1}", note: "Anchor the commit." },
      { command: "git switch rescue/analytics", note: "Inspect the rescued work." },
    ],
  },
];

export function getChallenge(slug: string): Mission | undefined {
  return challenges.find((challenge) => challenge.slug === slug);
}
