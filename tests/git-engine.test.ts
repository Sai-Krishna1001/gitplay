import { describe, expect, it } from "vitest";
import { runCommand } from "@/lib/git-engine/engine";
import { emptyRepository } from "@/lib/git-engine/repository";
import { createSeedSimulation } from "@/lib/git-engine/seed";
import type { Simulation } from "@/lib/git-engine/types";

function createSimulation(): Simulation {
  const identity = { name: "Test User", email: "test@example.com" };
  return {
    id: "sim-test",
    name: "Test",
    projectName: "demo",
    description: "",
    developers: [
      {
        id: "dev-a",
        name: "Test User",
        email: identity.email,
        role: "Developer",
        color: "#3ee0a1",
        avatarSeed: "Test User",
        repo: {
          ...emptyRepository(identity),
          config: {
            ...emptyRepository(identity).config,
            userName: identity.name,
            userEmail: identity.email,
          },
        },
      },
    ],
    activeDeveloperId: "dev-a",
    remote: {
      name: "origin",
      url: "git@example.com:demo.git",
      branches: {},
      commits: {},
      tags: {},
    },
    activity: [],
    pullRequests: [],
    createdAt: 0,
  };
}

let clock = 1_700_000_000_000;

function run(sim: Simulation, command: string, now = clock++) {
  return runCommand(sim, command, { now });
}

function write(sim: Simulation, path: string, content: string) {
  sim.developers[0]!.repo.workingTree[path] = content;
}

function text(result: ReturnType<typeof run>): string {
  return result.lines.map((line) => line.text).join("\n");
}

describe("seed simulation", () => {
  it("builds a three-developer shared remote with history", () => {
    const sim = createSeedSimulation();
    expect(sim.developers).toHaveLength(3);
    expect(Object.keys(sim.remote.commits).length).toBeGreaterThanOrEqual(5);
    expect(sim.remote.branches.main).toBeTruthy();
    expect(sim.developers.find((developer) => developer.id === "dev-leo")?.repo.commits).toBeTruthy();
    const maya = sim.developers.find((developer) => developer.id === "dev-maya")!;
    expect(maya.repo.head).toEqual({ type: "branch", branch: "feature/task-filters" });
    expect(maya.repo.remoteRefs["origin/main"]).toBe(sim.remote.branches.main);
    expect(maya.repo.branches.main?.commit).not.toBe(maya.repo.branches["feature/task-filters"]?.commit);
  });

  it("has a clean working tree for Maya and an open pull request", () => {
    const sim = createSeedSimulation();
    const maya = sim.developers.find((developer) => developer.id === "dev-maya")!;
    expect(maya.repo.conflicts).toHaveLength(0);
    expect(sim.pullRequests).toHaveLength(1);
    expect(sim.pullRequests[0]?.status).toBe("open");
  });
});

describe("basic workflow", () => {
  it("initializes, stages, commits, and logs", () => {
    const sim = createSimulation();
    expect(text(run(sim, "git init"))).toContain("Initialized empty Git repository");
    write(sim, "README.md", "# Demo\n");
    write(sim, "src/index.ts", "export const value = 1;\n");

    const status = run(sim, "git status");
    expect(text(status)).toContain("Untracked files:");
    expect(text(status)).toContain("README.md");

    expect(run(sim, "git add .").ok).toBe(true);
    const committed = run(sim, "git commit -m \"Initial commit\"");
    expect(text(committed)).toContain("Initial commit");
    expect(committed.ok).toBe(true);

    const repo = sim.developers[0]!.repo;
    const head = repo.branches.main?.commit;
    expect(head).toBeTruthy();
    expect(repo.commits[head!]?.files["README.md"]).toBe("# Demo\n");
    expect(repo.branches.main?.name).toBe("main");

    const log = run(sim, "git log --oneline");
    expect(text(log)).toContain("Initial commit");
    expect(text(log)).not.toContain("fatal");
  });

  it("stages only tracked changes with commit -am", () => {
    const sim = createSimulation();
    run(sim, "git init");
    write(sim, "a.txt", "one\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"one\"");
    write(sim, "a.txt", "two\n");
    const result = run(sim, "git commit -am \"two\"");
    expect(result.ok).toBe(true);
    const repo = sim.developers[0]!.repo;
    expect(Object.keys(repo.commits)).toHaveLength(2);
    const head = repo.branches.main?.commit;
    expect(repo.commits[head!]?.files["a.txt"]).toBe("two\n");
  });

  it("reports an error when committing without staged changes", () => {
    const sim = createSimulation();
    run(sim, "git init");
    write(sim, "a.txt", "one\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"one\"");
    const result = run(sim, "git commit -m \"empty\"");
    expect(result.ok).toBe(false);
    expect(text(result)).toContain("nothing to commit");
  });

  it("keeps ignored files out of commits", () => {
    const sim = createSimulation();
    run(sim, "git init");
    write(sim, ".env", "SECRET=1\n");
    write(sim, "app.ts", "console.log('hi')\n");
    run(sim, "git add .");
    const repo = sim.developers[0]!.repo;
    expect(repo.index[".env"]).toBeUndefined();
    expect(repo.index["app.ts"]).toBe("console.log('hi')\n");
  });
});

describe("branching and merging", () => {
  function baseSim(): Simulation {
    const sim = createSimulation();
    run(sim, "git init");
    write(sim, "app.ts", "line 1\nline 2\nline 3\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"base\"");
    return sim;
  }

  it("creates and switches branches without copying history", () => {
    const sim = baseSim();
    const repo = sim.developers[0]!.repo;
    const base = repo.branches.main?.commit;
    expect(text(run(sim, "git switch -c feature"))).toContain("Switched to a new branch 'feature'");
    expect(repo.branches.feature?.commit).toBe(base);
    write(sim, "feature.txt", "feature\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"feature work\"");
    expect(repo.branches.feature?.commit).not.toBe(base);
    expect(repo.branches.main?.commit).toBe(base);

    run(sim, "git switch main");
    expect(repo.workingTree["feature.txt"]).toBeUndefined();
    run(sim, "git switch feature");
    expect(repo.workingTree["feature.txt"]).toBe("feature\n");
  });

  it("fast-forwards a merge when possible", () => {
    const sim = baseSim();
    run(sim, "git switch -c feature");
    write(sim, "feature.txt", "feature\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"feature work\"");
    run(sim, "git switch main");
    const result = run(sim, "git merge feature");
    expect(text(result)).toContain("Fast-forward");
    const repo = sim.developers[0]!.repo;
    expect(repo.branches.main?.commit).toBe(repo.branches.feature?.commit);
    expect(repo.workingTree["feature.txt"]).toBe("feature\n");
  });

  it("creates a merge commit for divergent branches", () => {
    const sim = baseSim();
    run(sim, "git switch -c feature");
    write(sim, "feature.txt", "feature\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"feature work\"");
    run(sim, "git switch main");
    write(sim, "main.txt", "main\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"main work\"");
    const result = run(sim, "git merge feature");
    expect(result.ok).toBe(true);
    expect(text(result)).toContain("Merge made by the 'ort' strategy");
    const repo = sim.developers[0]!.repo;
    const head = repo.branches.main?.commit;
    expect(repo.commits[head!]?.parents).toHaveLength(2);
    expect(repo.workingTree["feature.txt"]).toBe("feature\n");
    expect(repo.workingTree["main.txt"]).toBe("main\n");
  });

  it("pauses on a conflict, then completes after resolution", () => {
    const sim = baseSim();
    run(sim, "git switch -c feature");
    write(sim, "app.ts", "line 1\nfeature change\nline 3\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"feature edit\"");
    run(sim, "git switch main");
    write(sim, "app.ts", "line 1\nmain change\nline 3\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"main edit\"");

    const conflict = run(sim, "git merge feature");
    expect(conflict.ok).toBe(false);
    expect(text(conflict)).toContain("CONFLICT");
    const repo = sim.developers[0]!.repo;
    expect(repo.mergeState?.kind).toBe("merge");
    expect(repo.conflicts[0]?.path).toBe("app.ts");
    expect(repo.workingTree["app.ts"]).toContain("<<<<<<<");
    expect(text(run(sim, "git commit -m \"merge\""))).toContain("unmerged files");

    repo.workingTree["app.ts"] = "line 1\nresolved change\nline 3\n";
    run(sim, "git add app.ts");
    const completed = run(sim, "git commit -m \"merge feature\"");
    expect(completed.ok).toBe(true);
    expect(repo.mergeState).toBeNull();
    expect(repo.conflicts).toHaveLength(0);
    const head = repo.branches.main?.commit;
    expect(repo.commits[head!]?.parents).toHaveLength(2);
    expect(repo.workingTree["app.ts"]).toBe("line 1\nresolved change\nline 3\n");
  });

  it("aborts a merge and restores the previous state", () => {
    const sim = baseSim();
    run(sim, "git switch -c feature");
    write(sim, "app.ts", "feature\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"feature edit\"");
    run(sim, "git switch main");
    write(sim, "app.ts", "main\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"main edit\"");
    const before = sim.developers[0]!.repo.branches.main?.commit;
    run(sim, "git merge feature");
    const aborted = run(sim, "git merge --abort");
    expect(aborted.ok).toBe(true);
    const repo = sim.developers[0]!.repo;
    expect(repo.mergeState).toBeNull();
    expect(repo.conflicts).toHaveLength(0);
    expect(repo.branches.main?.commit).toBe(before);
    expect(repo.workingTree["app.ts"]).toBe("main\n");
  });
});

describe("history rewriting", () => {
  function simWithCommits(): Simulation {
    const sim = createSimulation();
    run(sim, "git init");
    for (let index = 1; index <= 3; index += 1) {
      write(sim, "log.txt", `version ${index}\n`);
      run(sim, "git add .");
      run(sim, "git commit -m \"commit ${index}\"");
    }
    return sim;
  }

  it("soft reset moves HEAD but keeps staged changes", () => {
    const sim = simWithCommits();
    const repo = sim.developers[0]!.repo;
    const before = repo.branches.main?.commit;
    run(sim, "git reset --soft HEAD~1");
    expect(repo.branches.main?.commit).not.toBe(before);
    expect(repo.index["log.txt"]).toBe("version 3\n");
    expect(repo.workingTree["log.txt"]).toBe("version 3\n");
    expect(repo.reflog[0]?.message).toContain("reset");
  });

  it("hard reset restores index and working tree", () => {
    const sim = simWithCommits();
    const repo = sim.developers[0]!.repo;
    write(sim, "log.txt", "dirty\n");
    write(sim, "scratch.txt", "untracked\n");
    run(sim, "git reset --hard HEAD~1");
    expect(repo.workingTree["log.txt"]).toBe("version 2\n");
    expect(repo.index["log.txt"]).toBe("version 2\n");
    expect(repo.workingTree["scratch.txt"]).toBe("untracked\n");
  });

  it("stashes and restores working changes", () => {
    const sim = simWithCommits();
    const repo = sim.developers[0]!.repo;
    write(sim, "log.txt", "work in progress\n");
    write(sim, "new.txt", "untracked\n");
    const saved = run(sim, "git stash push -u -m \"wip\"");
    expect(saved.ok).toBe(true);
    expect(repo.stashes).toHaveLength(1);
    expect(repo.workingTree["log.txt"]).toBe("version 3\n");
    expect(repo.workingTree["new.txt"]).toBeUndefined();

    const popped = run(sim, "git stash pop");
    expect(popped.ok).toBe(true);
    expect(repo.workingTree["log.txt"]).toBe("work in progress\n");
    expect(repo.stashes).toHaveLength(0);
  });

  it("rebases feature commits onto main and rewrites hashes", () => {
    const sim = simWithCommits();
    run(sim, "git switch -c feature");
    write(sim, "feature.txt", "a\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"feature a\"");
    write(sim, "feature.txt", "a\nb\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"feature b\"");
    const oldFeature = sim.developers[0]!.repo.branches.feature?.commit;
    run(sim, "git switch main");
    write(sim, "main.txt", "main\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"main moves\"");
    run(sim, "git switch feature");

    const result = run(sim, "git rebase main");
    expect(result.ok).toBe(true);
    expect(text(result)).toContain("Successfully rebased");
    const repo = sim.developers[0]!.repo;
    expect(repo.rebaseState).toBeNull();
    expect(repo.branches.feature?.commit).not.toBe(oldFeature);
    const head = repo.branches.feature?.commit;
    expect(repo.commits[head!]?.files["main.txt"]).toBe("main\n");
    expect(repo.commits[head!]?.files["feature.txt"]).toBe("a\nb\n");
  });

  it("aborts a rebase to restore the original branch", () => {
    const sim = simWithCommits();
    run(sim, "git switch -c feature");
    write(sim, "shared.txt", "feature\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"feature edit\"");
    run(sim, "git switch main");
    write(sim, "shared.txt", "main\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"main edit\"");
    run(sim, "git switch feature");
    const before = sim.developers[0]!.repo.branches.feature?.commit;
    const result = run(sim, "git rebase main");
    expect(result.ok).toBe(false);
    expect(sim.developers[0]!.repo.rebaseState).not.toBeNull();
    const aborted = run(sim, "git rebase --abort");
    expect(aborted.ok).toBe(true);
    const repo = sim.developers[0]!.repo;
    expect(repo.rebaseState).toBeNull();
    expect(repo.branches.feature?.commit).toBe(before);
  });

  it("reverts a commit by appending an inverse commit", () => {
    const sim = simWithCommits();
    const repo = sim.developers[0]!.repo;
    const target = repo.branches.main?.commit;
    const result = run(sim, `git revert ${target}`);
    expect(result.ok).toBe(true);
    const head = repo.branches.main?.commit;
    expect(head).not.toBe(target);
    expect(repo.commits[head!]?.message).toContain("Revert");
    expect(repo.commits[head!]?.files["log.txt"]).toBe("version 2\n");
  });

  it("cherry-picks a commit onto another branch", () => {
    const sim = simWithCommits();
    run(sim, "git switch -c feature");
    write(sim, "picked.txt", "picked\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"pick me\"");
    const picked = sim.developers[0]!.repo.branches.feature?.commit;
    run(sim, "git switch main");
    const result = run(sim, `git cherry-pick ${picked}`);
    expect(result.ok).toBe(true);
    const repo = sim.developers[0]!.repo;
    const head = repo.branches.main?.commit;
    expect(head).not.toBe(picked);
    expect(repo.commits[head!]?.files["picked.txt"]).toBe("picked\n");
    expect(repo.commits[head!]?.message).toBe("pick me");
  });
});

describe("remotes", () => {
  function syncedSim(): Simulation {
    const sim = createSimulation();
    run(sim, "git init");
    write(sim, "app.ts", "one\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"initial\"");
    run(sim, "git remote add origin git@example.com:demo.git");
    run(sim, "git push -u origin main");
    return sim;
  }

  it("pushes main and sets the upstream", () => {
    const sim = syncedSim();
    const repo = sim.developers[0]!.repo;
    expect(sim.remote.branches.main).toBe(repo.branches.main?.commit);
    expect(repo.branches.main?.upstream).toBe("origin/main");
    expect(repo.remoteRefs["origin/main"]).toBe(repo.branches.main?.commit);
  });

  it("rejects a non-fast-forward push", () => {
    const sim = syncedSim();
    const repo = sim.developers[0]!.repo;
    const original = repo.branches.main?.commit;
    write(sim, "app.ts", "local\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"local\"");

    sim.remote.commits["remote-only"] = {
      hash: "remote-only",
      message: "remote change",
      author: { name: "Other", email: "other@example.com" },
      committer: { name: "Other", email: "other@example.com" },
      timestamp: 1,
      parents: [original!],
      files: { "app.ts": "remote\n" },
      tree: "tree",
    };
    sim.remote.branches.main = "remote-only";

    const result = run(sim, "git push origin main");
    expect(result.ok).toBe(false);
    expect(text(result)).toContain("non-fast-forward");
    expect(sim.remote.branches.main).toBe("remote-only");
  });

  it("fetches remote commits without touching the working tree", () => {
    const sim = syncedSim();
    const repo = sim.developers[0]!.repo;
    sim.remote.branches.main = repo.branches.main?.commit;
    write(sim, "app.ts", "dirty\n");
    const result = run(sim, "git fetch origin");
    expect(result.ok).toBe(true);
    expect(repo.workingTree["app.ts"]).toBe("dirty\n");
    expect(repo.remoteRefs["origin/main"]).toBe(sim.remote.branches.main);
  });

  it("pulls remote changes into the current branch", () => {
    const sim = syncedSim();
    const repo = sim.developers[0]!.repo;
    const base = repo.branches.main!.commit;
    sim.remote.commits["remote-commit"] = {
      hash: "remote-commit",
      message: "remote work",
      author: { name: "Other", email: "other@example.com" },
      committer: { name: "Other", email: "other@example.com" },
      timestamp: 2,
      parents: [base],
      files: { "app.ts": "one\n", "remote.txt": "remote\n" },
      tree: "tree",
    };
    sim.remote.branches.main = "remote-commit";
    const result = run(sim, "git pull origin main");
    expect(result.ok).toBe(true);
    expect(repo.branches.main?.commit).toBe("remote-commit");
    expect(repo.workingTree["remote.txt"]).toBe("remote\n");
  });
});

describe("safety and error handling", () => {
  it("refuses destructive checkout over local changes", () => {
    const sim = createSimulation();
    run(sim, "git init");
    write(sim, "app.ts", "base\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"base\"");
    run(sim, "git switch -c feature");
    write(sim, "app.ts", "feature\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"feature\"");
    run(sim, "git switch main");
    write(sim, "app.ts", "dirty\n");
    const result = run(sim, "git switch feature");
    expect(result.ok).toBe(false);
    expect(text(result)).toContain("would be overwritten");
  });

  it("suggests a similar command for typos", () => {
    const sim = createSimulation();
    const result = run(sim, "git comit -m test");
    expect(result.ok).toBe(false);
    expect(text(result)).toContain("commit");
  });

  it("does not lose commits when resetting, thanks to the reflog", () => {
    const sim = createSimulation();
    run(sim, "git init");
    write(sim, "a.ts", "a\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"a\"");
    const repo = sim.developers[0]!.repo;
    const first = repo.branches.main!.commit;
    write(sim, "a.ts", "b\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"b\"");
    run(sim, "git reset --hard HEAD~1");
    expect(repo.branches.main?.commit).toBe(first);
    expect(repo.reflog.some((entry) => entry.to && entry.to !== first)).toBe(true);

    const restore = run(sim, "git reset --hard HEAD@{1}");
    expect(restore.ok).toBe(true);
    expect(repo.branches.main?.commit).not.toBe(first);
    expect(repo.workingTree["a.ts"]).toBe("b\n");
  });
});

describe("tags and interactive rebase", () => {
  it("pushes an annotated tag explicitly", () => {
    const sim = createSimulation();
    run(sim, "git init");
    write(sim, "app.ts", "one\n");
    run(sim, "git add .");
    run(sim, "git commit -m \"initial\"");
    run(sim, "git remote add origin git@example.com:demo.git");
    const tag = run(sim, 'git tag -a v1.0.0 -m "Release 1.0.0"');
    expect(tag.ok).toBe(true);

    const push = run(sim, "git push origin v1.0.0");
    expect(push.ok).toBe(true);
    expect(text(push)).toContain("new tag");

    const repo = sim.developers[0]!.repo;
    expect(sim.remote.tags["v1.0.0"]).toBe(repo.tags["v1.0.0"]?.commit);
  });

  it("returns a todo list for an interactive rebase over an ancestor", () => {
    const sim = createSimulation();
    run(sim, "git init");
    for (const message of ["one", "two", "three"]) {
      write(sim, "app.ts", `${message}\n`);
      run(sim, "git add .");
      run(sim, `git commit -m "${message}"`);
    }

    const opened = run(sim, "git rebase -i HEAD~3");
    expect(opened.ok).toBe(true);
    expect(opened.interactive?.items.map((item) => item.message)).toEqual(["one", "two", "three"]);

    const repo = sim.developers[0]!.repo;
    const base = repo.commits[repo.branches.main!.commit!]!.parents[0]!;
    const plan = opened.interactive!.items.map((item, index) => ({
      ...item,
      action: index === 0 ? ("pick" as const) : ("squash" as const),
    }));
    const applied = runCommand(sim, "git rebase -i HEAD~3", {
      now: clock++,
      interactivePlan: plan,
    });
    expect(applied.ok).toBe(true);
    expect(repo.branches.main?.commit).not.toBe(base);
    expect(repo.commits[repo.branches.main!.commit!]?.message).toBe("one\n\ntwo\n\nthree");
  });
});
