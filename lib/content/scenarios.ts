import { getStatus, headCommitHash, isAncestor } from "@/lib/git-engine/repository";
import {
  MISSION_DEVELOPER,
  branchIsAheadOf,
  commitAs,
  hasCommitMatching,
  headIsClean,
  mergeCommitOn,
  removeAs,
  repoFor,
  runAs,
  syncMain,
  writeAs,
  type Mission,
} from "./missions";

function mainRepo(sim: Parameters<NonNullable<Mission["checks"][number]["check"]>>[0]) {
  return repoFor(sim, MISSION_DEVELOPER);
}

export const scenarios: Mission[] = [
  {
    id: "scenario-revert-release",
    slug: "revert-a-bad-release",
    title: "Revert a bad release",
    subtitle: "Undo a pushed commit without rewriting history",
    category: "Production safety",
    difficulty: "Starter",
    minutes: 6,
    description:
      "A commit is already on main and broke the checkout flow. Rewriting history would break every teammate who has pulled, so undo it with a new commit.",
    context:
      "Maya has just pushed an experimental checkout change directly to main. The team's CI is red, but two developers have already pulled the commit.",
    objective:
      "Revert the latest commit on main, then push the revert so everyone receives the fix.",
    prepare: (sim) => {
      syncMain(sim);
      const repo = repoFor(sim);
      const readme = repo.workingTree["README.md"] ?? "";
      writeAs(
        sim,
        MISSION_DEVELOPER,
        "README.md",
        `${readme}\n## Experimental checkout\n\nCheckout is temporarily enabled for 100% of users.\n`,
      );
      commitAs(sim, MISSION_DEVELOPER, "feat: enable experimental checkout");
      runAs(sim, MISSION_DEVELOPER, "git push origin main");
    },
    checks: [
      {
        id: "revert-commit",
        label: "A revert commit exists on main",
        check: (sim) => hasCommitMatching(mainRepo(sim), (message) => /^Revert /i.test(message)),
        hint: "Use git revert HEAD. It creates a new commit instead of moving the branch pointer.",
      },
      {
        id: "no-experimental",
        label: "The experimental checkout text is gone from HEAD",
        check: (sim) => !(mainRepo(sim).workingTree["README.md"] ?? "").includes("Experimental checkout"),
        hint: "The revert should undo the change to README.md as well as the commit metadata.",
      },
      {
        id: "pushed",
        label: "The revert is pushed to origin/main",
        check: (sim) => sim.remote.branches.main === mainRepo(sim).branches.main?.commit,
        hint: "A local revert does not help CI until you push it.",
      },
      {
        id: "clean",
        label: "The working tree is clean",
        check: (sim) => getStatus(mainRepo(sim)).clean,
      },
    ],
    hints: [
      "git revert HEAD creates the inverse commit with a generated message.",
      "After reverting, git push origin main publishes the fix.",
      "Do not use reset --hard here: the commit is already shared.",
    ],
    solution: [
      { command: "git switch main", note: "Make sure main is checked out." },
      { command: "git revert HEAD", note: "Append an inverse commit." },
      { command: "git push origin main", note: "Publish the fix." },
    ],
  },
  {
    id: "scenario-stash-context",
    slug: "stash-an-interruption",
    title: "Stash an interruption",
    subtitle: "Park unfinished work and switch context safely",
    category: "Context switching",
    difficulty: "Starter",
    minutes: 7,
    description:
      "You are halfway through a search feature when an urgent documentation fix lands on your desk. Save the work, fix main, then restore your feature.",
    context:
      "You are on wip/search with edits to src/search.ts and an untracked notes file. The docs fix must go to main and be pushed before you continue.",
    objective:
      "Stash all work including untracked files, switch to main, add and commit docs/search.md from the repo root, push, then return to wip/search and restore the stash.",
    prepare: (sim) => {
      syncMain(sim);
      runAs(sim, MISSION_DEVELOPER, "git switch -c wip/search");
      writeAs(
        sim,
        MISSION_DEVELOPER,
        "src/search.ts",
        `export function searchTasks(query: string): string[] {\n  // TODO: wire into the store\n  return query ? [] : [];\n}\n`,
      );
      writeAs(
        sim,
        MISSION_DEVELOPER,
        "notes/todo.md",
        `- [ ] debounce input\n- [ ] highlight matches\n- [ ] keyboard shortcut\n`,
      );
    },
    checks: [
      {
        id: "stash-empty",
        label: "The stash stack is empty",
        check: (sim) => mainRepo(sim).stashes.length === 0,
        hint: "After restoring, use git stash pop rather than apply if you want the entry removed.",
      },
      {
        id: "restored-feature",
        label: "The search module is back in the working tree",
        check: (sim) => (mainRepo(sim).workingTree["src/search.ts"] ?? "").includes("searchTasks"),
        hint: "Switch back to wip/search and pop the stash.",
      },
      {
        id: "restored-untracked",
        label: "The untracked notes file was stashed and restored",
        check: (sim) => (mainRepo(sim).workingTree["notes/todo.md"] ?? "").includes("debounce"),
        hint: "Include untracked files with git stash push -u.",
      },
      {
        id: "docs-commit",
        label: "main contains a docs/search.md commit",
        check: (sim) => {
          const repo = mainRepo(sim);
          const mainTip = repo.branches.main?.commit;
          if (!mainTip) return false;
          const head = repo.commits[mainTip];
          if (!head) return false;
          return (
            head.files["docs/search.md"] !== undefined ||
            hasCommitMatching(repo, (message) => /docs|search/i.test(message), mainTip)
          );
        },
      },
      {
        id: "docs-pushed",
        label: "main is pushed to origin",
        check: (sim) => sim.remote.branches.main === mainRepo(sim).branches.main?.commit,
        hint: "Push main after committing the docs fix.",
      },
    ],
    hints: [
      "git stash push -u -m \"wip: search\" records tracked and untracked changes.",
      "Create docs/search.md on main, then git add . and commit.",
      "Return with git switch wip/search and run git stash pop.",
    ],
    solution: [
      { command: 'git stash push -u -m "wip: search"', note: "Save both edits and the notes file." },
      { command: "git switch main", note: "Move to the integration branch." },
      { command: "git add .", note: "Stage the docs fix." },
      { command: 'git commit -m "docs: add search documentation"', note: "Commit it." },
      { command: "git push origin main", note: "Publish the urgent fix." },
      { command: "git switch wip/search", note: "Return to the feature." },
      { command: "git stash pop", note: "Restore and drop the stash." },
    ],
  },
  {
    id: "scenario-merge-conflict",
    slug: "resolve-a-merge-conflict",
    title: "Resolve a merge conflict",
    subtitle: "Two branches changed the same heading",
    category: "Collaboration",
    difficulty: "Intermediate",
    minutes: 9,
    description:
      "A feature branch rebranded the app while main was renamed for a product launch. Both touched the same line, so Git needs a human decision.",
    context:
      "feature/checkout-copy changes the heading to TaskFlow Pro. Main has already moved to TaskFlow Cloud. The launch name must win, but the merge must still complete.",
    objective:
      "Merge feature/checkout-copy into main, resolve the conflict so the heading reads TaskFlow Cloud, stage the file, and commit the merge.",
    prepare: (sim) => {
      syncMain(sim);
      runAs(sim, MISSION_DEVELOPER, "git switch -c feature/checkout-copy");
      const repo = repoFor(sim);
      const render = repo.workingTree["src/render.ts"] ?? "";
      writeAs(sim, MISSION_DEVELOPER, "src/render.ts", render.replace("<h1>TaskFlow</h1>", "<h1>TaskFlow Pro</h1>"));
      commitAs(sim, MISSION_DEVELOPER, "feat: rebrand heading to TaskFlow Pro");
      runAs(sim, MISSION_DEVELOPER, "git switch main");
      writeAs(sim, MISSION_DEVELOPER, "src/render.ts", render.replace("<h1>TaskFlow</h1>", "<h1>TaskFlow Cloud</h1>"));
      commitAs(sim, MISSION_DEVELOPER, "feat: rename product to TaskFlow Cloud");
    },
    checks: [
      {
        id: "merge-commit",
        label: "main contains a merge commit",
        check: (sim) => mergeCommitOn(mainRepo(sim), "main"),
        hint: "git merge feature/checkout-copy creates a two-parent commit when it succeeds.",
      },
      {
        id: "cloud-heading",
        label: "The resolved heading is TaskFlow Cloud",
        check: (sim) => (mainRepo(sim).workingTree["src/render.ts"] ?? "").includes("TaskFlow Cloud"),
      },
      {
        id: "no-markers",
        label: "No conflict markers remain",
        check: (sim) => !(mainRepo(sim).workingTree["src/render.ts"] ?? "").includes("<<<<<<<"),
        hint: "Edit the file, remove the markers, and git add it before committing.",
      },
      {
        id: "clean",
        label: "The merge is complete and the tree is clean",
        check: (sim) => mainRepo(sim).mergeState === null && getStatus(mainRepo(sim)).clean,
      },
    ],
    hints: [
      "git merge feature/checkout-copy pauses with conflict markers in src/render.ts.",
      "Keep the TaskFlow Cloud line and delete the marker block.",
      "git add src/render.ts marks it resolved; git commit concludes the merge.",
    ],
    solution: [
      { command: "git merge feature/checkout-copy", note: "Start the merge and hit the conflict." },
      { command: "git add src/render.ts", note: "Stage the resolved file after editing it." },
      { command: 'git commit -m "merge: integrate TaskFlow Cloud heading"', note: "Conclude the merge." },
    ],
  },
  {
    id: "scenario-rebase-feature",
    slug: "rebase-onto-main",
    title: "Rebase before review",
    subtitle: "Linearise a feature branch on top of main",
    category: "Collaboration",
    difficulty: "Intermediate",
    minutes: 8,
    description:
      "Main received a README update while your quick-actions feature was in progress. Rebase the feature so review shows only your commits.",
    context:
      "feature/quick-actions contains one commit based on an older main. Main has a new documentation commit. You want a linear branch with no merge commit.",
    objective:
      "Switch to feature/quick-actions, rebase it onto main, and leave the working tree clean. The feature branch must contain main's latest commit.",
    prepare: (sim) => {
      syncMain(sim);
      runAs(sim, MISSION_DEVELOPER, "git switch -c feature/quick-actions");
      const repo = repoFor(sim);
      const mainFile = repo.workingTree["src/main.ts"] ?? "";
      writeAs(
        sim,
        MISSION_DEVELOPER,
        "src/main.ts",
        `${mainFile}\nexport function bindShortcuts(): void {\n  document.addEventListener("keydown", (event) => {\n    if (event.key === "/") document.querySelector<HTMLInputElement>("input")?.focus();\n  });\n}\n`,
      );
      commitAs(sim, MISSION_DEVELOPER, "feat: bind keyboard shortcuts");
      runAs(sim, MISSION_DEVELOPER, "git switch main");
      const readme = repo.workingTree["README.md"] ?? "";
      writeAs(sim, MISSION_DEVELOPER, "README.md", `${readme}\n## Keyboard shortcuts\n\nPress / to focus the task input.\n`);
      commitAs(sim, MISSION_DEVELOPER, "docs: document keyboard shortcuts");
    },
    checks: [
      {
        id: "on-feature",
        label: "HEAD is on feature/quick-actions",
        check: (sim) => {
          const repo = mainRepo(sim);
          return repo.head.type === "branch" && repo.head.branch === "feature/quick-actions";
        },
        hint: "Switch back to the feature branch before rebasing.",
      },
      {
        id: "contains-main",
        label: "The feature contains main's latest commit",
        check: (sim) => {
          const repo = mainRepo(sim);
          const main = repo.branches.main?.commit;
          const feature = repo.branches["feature/quick-actions"]?.commit;
          return Boolean(main && feature && isAncestor(repo, main, feature));
        },
        hint: "After git rebase main, main's tip is an ancestor of the feature branch.",
      },
      {
        id: "linear",
        label: "The feature has no merge commit",
        check: (sim) => !mergeCommitOn(mainRepo(sim), "feature/quick-actions"),
        hint: "Use rebase, not merge, to keep the branch linear.",
      },
      {
        id: "clean",
        label: "The working tree is clean and no rebase is in progress",
        check: (sim) => mainRepo(sim).rebaseState === null && getStatus(mainRepo(sim)).clean,
      },
      {
        id: "shortcut-file",
        label: "The keyboard shortcut code survived the rebase",
        check: (sim) => (mainRepo(sim).workingTree["src/main.ts"] ?? "").includes("bindShortcuts"),
      },
    ],
    hints: [
      "git switch feature/quick-actions",
      "git rebase main replays the feature commit on the new base.",
      "If a conflict appears, resolve, stage, then git rebase --continue.",
    ],
    solution: [
      { command: "git switch feature/quick-actions", note: "Check out the feature." },
      { command: "git rebase main", note: "Replay its commits on the latest main." },
    ],
  },
  {
    id: "scenario-reflog-rescue",
    slug: "rescue-with-reflog",
    title: "Rescue work with the reflog",
    subtitle: "Recover a commit after a hard reset",
    category: "Recovery",
    difficulty: "Advanced",
    minutes: 9,
    description:
      "A hard reset threw away a pricing commit that was never pushed. The commit objects still exist; the reflog knows where they were.",
    context:
      "You were testing a reset and accidentally ran git reset --hard HEAD~1 on main. The pricing work is gone from the branch, but not from the object database.",
    objective:
      "Use the reflog to find the lost commit and restore main to it. The pricing file must be back in the working tree and history.",
    prepare: (sim) => {
      syncMain(sim);
      writeAs(
        sim,
        MISSION_DEVELOPER,
        "src/pricing.ts",
        `export interface PriceRule {\n  id: string;\n  percent: number;\n}\n\nexport function applyDiscount(total: number, rule: PriceRule): number {\n  return total - (total * rule.percent) / 100;\n}\n`,
      );
      commitAs(sim, MISSION_DEVELOPER, "feat: add pricing rules");
      runAs(sim, MISSION_DEVELOPER, "git reset --hard HEAD~1");
    },
    checks: [
      {
        id: "commit-restored",
        label: "A pricing commit is reachable from main",
        check: (sim) => hasCommitMatching(mainRepo(sim), (message) => /pricing/i.test(message)),
        hint: "git reflog shows the pre-reset HEAD. Reset back to that hash.",
      },
      {
        id: "file-restored",
        label: "src/pricing.ts is back in the working tree",
        check: (sim) => (mainRepo(sim).workingTree["src/pricing.ts"] ?? "").includes("applyDiscount"),
        hint: "A hard reset to the reflog entry restores index and working tree together.",
      },
      {
        id: "clean",
        label: "The working tree is clean",
        check: (sim) => getStatus(mainRepo(sim)).clean,
      },
    ],
    hints: [
      "git reflog lists the commit you reset away from.",
      "git reset --hard HEAD@{1} moves main back and restores files.",
      "Alternatively, create a branch at the lost hash, then reset main to it.",
    ],
    solution: [
      { command: "git reflog", note: "Find the entry before the reset." },
      { command: "git reset --hard HEAD@{1}", note: "Restore the branch and files." },
    ],
  },
  {
    id: "scenario-release-tag",
    slug: "ship-a-release",
    title: "Ship a tagged release",
    subtitle: "Commit notes, tag, and publish",
    category: "Release engineering",
    difficulty: "Intermediate",
    minutes: 8,
    description:
      "Prepare the v1.1.0 release notes, commit them, create an annotated tag, and publish both the branch and the tag.",
    context:
      "The release checklist is ready in the working tree as CHANGELOG.md. The version bump is already applied to package.json. Nothing is staged yet.",
    objective:
      "Commit the release preparation, create an annotated tag named v1.1.0, push main, and push the tag.",
    prepare: (sim) => {
      syncMain(sim);
      writeAs(
        sim,
        MISSION_DEVELOPER,
        "CHANGELOG.md",
        `# Changelog\n\n## 1.1.0\n\n- Add task filters\n- Reject blank task titles\n- Document keyboard shortcuts\n`,
      );
      const repo = repoFor(sim);
      writeAs(
        sim,
        MISSION_DEVELOPER,
        "package.json",
        (repo.workingTree["package.json"] ?? "").replace('"version": "0.1.0"', '"version": "1.1.0"'),
      );
    },
    checks: [
      {
        id: "release-commit",
        label: "The release changes are committed",
        check: (sim) => {
          const repo = mainRepo(sim);
          const head = headCommitHash(repo);
          return Boolean(head && repo.commits[head]?.files["CHANGELOG.md"]?.includes("1.1.0"));
        },
        hint: "Stage CHANGELOG.md and package.json, then commit.",
      },
      {
        id: "tag-exists",
        label: "An annotated v1.1.0 tag exists",
        check: (sim) => mainRepo(sim).tags["v1.1.0"]?.annotated === true,
        hint: "Use git tag -a v1.1.0 -m \"Release 1.1.0\".",
      },
      {
        id: "tag-pushed",
        label: "The tag is on the remote",
        check: (sim) =>
          sim.remote.tags["v1.1.0"] !== undefined &&
          sim.remote.tags["v1.1.0"] === mainRepo(sim).tags["v1.1.0"]?.commit,
        hint: "git push origin v1.1.0, or git push --tags.",
      },
      {
        id: "main-pushed",
        label: "main is pushed to origin",
        check: (sim) => sim.remote.branches.main === mainRepo(sim).branches.main?.commit,
      },
      {
        id: "clean",
        label: "The working tree is clean",
        check: (sim) => getStatus(mainRepo(sim)).clean,
      },
    ],
    hints: [
      "git add . then git commit -m \"chore: prepare v1.1.0 release\".",
      "Annotated tags need -a and -m.",
      "Ordinary pushes do not include tags; push the tag explicitly.",
    ],
    solution: [
      { command: "git add .", note: "Stage the release notes and version bump." },
      { command: 'git commit -m "chore: prepare v1.1.0 release"', note: "Commit the release state." },
      { command: 'git tag -a v1.1.0 -m "Release 1.1.0"', note: "Mark the release." },
      { command: "git push origin main", note: "Publish the commit." },
      { command: "git push origin v1.1.0", note: "Publish the tag." },
    ],
  },
  {
    id: "scenario-push-rejected",
    slug: "recover-a-rejected-push",
    title: "Recover a rejected push",
    subtitle: "Integrate remote work, then publish",
    category: "Collaboration",
    difficulty: "Advanced",
    minutes: 10,
    description:
      "You committed locally while a teammate pushed to main. Your push is rejected as non-fast-forward. Integrate their work without losing yours.",
    context:
      "Maya added a theme toggle on main. Meanwhile Leo pushed a store improvement to origin/main. The two changes touch different files, so a rebase should be clean.",
    objective:
      "Integrate origin/main into your local main and push. Both your theme toggle and Leo's store improvement must be in the remote history.",
    prepare: (sim) => {
      syncMain(sim);
      writeAs(
        sim,
        MISSION_DEVELOPER,
        "src/render.ts",
        `${repoFor(sim).workingTree["src/render.ts"] ?? ""}\n// Theme toggle is wired in the settings panel.\n`,
      );
      commitAs(sim, MISSION_DEVELOPER, "feat: add local theme toggle");

      runAs(sim, "dev-leo", "git switch main");
      runAs(sim, "dev-leo", "git pull origin main");
      writeAs(
        sim,
        "dev-leo",
        "src/store.ts",
        `${repoFor(sim, "dev-leo").workingTree["src/store.ts"] ?? ""}\nexport function activeCount(): number {\n  return listTasks().filter((task) => !task.done).length;\n}\n`,
      );
      commitAs(sim, "dev-leo", "feat: expose active task count");
      runAs(sim, "dev-leo", "git push origin main");
    },
    checks: [
      {
        id: "remote-synced",
        label: "origin/main points at your local main tip",
        check: (sim) => sim.remote.branches.main === mainRepo(sim).branches.main?.commit,
        hint: "After integrating, git push origin main.",
      },
      {
        id: "local-change",
        label: "Your theme toggle commit is in main history",
        check: (sim) => hasCommitMatching(mainRepo(sim), (message) => /theme toggle/i.test(message)),
      },
      {
        id: "remote-change",
        label: "Leo's active count commit is in main history",
        check: (sim) => hasCommitMatching(mainRepo(sim), (message) => /active task count/i.test(message)),
        hint: "Fetch or pull to bring origin/main into your repository before pushing.",
      },
      {
        id: "files",
        label: "Both file changes are present",
        check: (sim) => {
          const repo = mainRepo(sim);
          return (
            (repo.workingTree["src/render.ts"] ?? "").includes("Theme toggle") &&
            (repo.workingTree["src/store.ts"] ?? "").includes("activeCount")
          );
        },
      },
      {
        id: "clean",
        label: "The working tree is clean and no operation is pending",
        check: (sim) => getStatus(mainRepo(sim)).clean && mainRepo(sim).rebaseState === null,
      },
    ],
    hints: [
      "The rejection is a signal, not an error you bypass with --force.",
      "git pull --rebase origin main replays your local commit on top of Leo's work.",
      "Then git push origin main succeeds as a fast-forward.",
    ],
    solution: [
      { command: "git pull --rebase origin main", note: "Integrate Leo's commit linearly." },
      { command: "git push origin main", note: "Publish both changes." },
    ],
  },
  {
    id: "scenario-branch-cleanup",
    slug: "clean-up-merged-branches",
    title: "Clean up merged branches",
    subtitle: "Keep the ref list honest",
    category: "Repository hygiene",
    difficulty: "Starter",
    minutes: 6,
    description:
      "Three branches were merged long ago and still clutter the branch list. One experiment is unmerged and must be kept.",
    context:
      "feature/analytics, feature/exports, and experiment/old-header all point at ancestors of main. feature/unmerged contains work that has not landed.",
    objective:
      "Delete the three merged branches with the safe delete flag. Leave feature/unmerged intact.",
    prepare: (sim) => {
      syncMain(sim);
      runAs(sim, MISSION_DEVELOPER, "git branch feature/analytics");
      runAs(sim, MISSION_DEVELOPER, "git branch feature/exports");
      runAs(sim, MISSION_DEVELOPER, "git branch experiment/old-header");
      runAs(sim, MISSION_DEVELOPER, "git switch -c feature/unmerged");
      writeAs(
        sim,
        MISSION_DEVELOPER,
        "src/export.ts",
        `export function exportCsv(rows: string[][]): string {\n  return rows.map((row) => row.join(",")).join("\\n");\n}\n`,
      );
      commitAs(sim, MISSION_DEVELOPER, "feat: add CSV export helper");
      runAs(sim, MISSION_DEVELOPER, "git switch main");
    },
    checks: [
      {
        id: "analytics-gone",
        label: "feature/analytics is deleted",
        check: (sim) => !mainRepo(sim).branches["feature/analytics"],
      },
      {
        id: "exports-gone",
        label: "feature/exports is deleted",
        check: (sim) => !mainRepo(sim).branches["feature/exports"],
      },
      {
        id: "experiment-gone",
        label: "experiment/old-header is deleted",
        check: (sim) => !mainRepo(sim).branches["experiment/old-header"],
      },
      {
        id: "unmerged-kept",
        label: "feature/unmerged still exists",
        check: (sim) => Boolean(mainRepo(sim).branches["feature/unmerged"]),
        hint: "This branch contains unmerged work; keep it.",
      },
    ],
    hints: [
      "git branch -d refuses to delete unmerged branches, which is the safety you want.",
      "You can delete several branches in one command.",
      "Do not use -D on feature/unmerged.",
    ],
    solution: [
      {
        command: "git branch -d feature/analytics feature/exports experiment/old-header",
        note: "Safe delete only works because all three are merged.",
      },
    ],
  },
];

export function getScenario(slug: string): Mission | undefined {
  return scenarios.find((scenario) => scenario.slug === slug);
}

export function getScenarioById(id: string): Mission | undefined {
  return scenarios.find((scenario) => scenario.id === id);
}
