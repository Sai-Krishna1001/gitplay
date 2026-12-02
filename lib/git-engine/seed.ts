import { runCommand } from "./engine";
import { cloneRepositoryFromRemote } from "./commands/remotes";
import { emptyRepository, nextId } from "./repository";
import type { DeveloperWorkspace, PullRequest, Simulation } from "./types";

export const REMOTE_URL = "git@github.com:gitverse/taskflow.git";
export const REMOTE_NAME = "origin";

const START = Date.UTC(2026, 0, 12, 9, 0, 0);
const MINUTE = 60_000;

const README = `# TaskFlow

TaskFlow is a small task manager used throughout the GitVerse lessons. It is
deliberately simple: plain TypeScript modules, no framework, and tests that run
with \`npm test\`.

## Scripts

- \`npm run dev\` - start the local development server
- \`npm test\` - run the unit tests
- \`npm run build\` - type-check and bundle the app

## Structure

\`\`\`
src/
  main.ts      app bootstrap
  task.ts      task model and validation
  store.ts     in-memory task store
  render.ts    DOM rendering
  filters.ts   filtering helpers
tests/
  task.test.ts
\`\`\`
`;

const GITIGNORE = `node_modules/
dist/
.env
.env.*
*.log
.DS_Store
coverage/
`;

const PACKAGE_JSON = `{
  "name": "taskflow",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "test": "vitest run"
  },
  "devDependencies": {
    "typescript": "^5.9.0",
    "vite": "^7.1.0",
    "vitest": "^4.0.0"
  }
}
`;

const TSCONFIG = `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "strict": true,
    "moduleResolution": "bundler",
    "skipLibCheck": true
  },
  "include": ["src", "tests"]
}
`;

const MAIN = `import { renderApp } from "./render";

const root = document.querySelector("#app");
if (!root) throw new Error("Missing #app root element");

renderApp(root);
`;

const STYLES = `:root {
  color-scheme: dark;
  font-family: Inter, system-ui, sans-serif;
  background: #0b0f14;
  color: #e6edf3;
}

body {
  margin: 0;
  min-height: 100vh;
}

.task-list {
  display: grid;
  gap: 0.5rem;
  padding: 1rem;
}

.task {
  border: 1px solid #223041;
  border-radius: 0.75rem;
  padding: 0.75rem 1rem;
}
`;

const TASK_MODEL = `export interface Task {
  id: string;
  title: string;
  done: boolean;
  createdAt: number;
}

export function createTask(title: string): Task {
  const trimmed = title.trim();
  return {
    id: crypto.randomUUID(),
    title: trimmed,
    done: false,
    createdAt: Date.now(),
  };
}
`;

const STORE = `import type { Task } from "./task";

const tasks = new Map<string, Task>();

export function addTask(task: Task): void {
  tasks.set(task.id, task);
}

export function listTasks(): Task[] {
  return [...tasks.values()].sort((a, b) => a.createdAt - b.createdAt);
}

export function toggleTask(id: string): void {
  const task = tasks.get(id);
  if (task) task.done = !task.done;
}

export function clearTasks(): void {
  tasks.clear();
}
`;

const RENDER_V1 = `import { listTasks, toggleTask } from "./store";

export function renderApp(root: HTMLElement): void {
  root.innerHTML = \`
    <main>
      <h1>TaskFlow</h1>
      <p data-empty>No tasks yet. Add one to get started.</p>
      <ul class="task-list" data-list></ul>
    </main>
  \`;

  const list = root.querySelector("[data-list]");
  if (!list) return;

  for (const task of listTasks()) {
    const item = document.createElement("li");
    item.className = "task";
    item.textContent = task.title;
    item.addEventListener("click", () => {
      toggleTask(task.id);
      renderApp(root);
    });
    list.append(item);
  }
}
`;

const TASK_TEST = `import { describe, expect, it } from "vitest";
import { createTask } from "../src/task";

describe("createTask", () => {
  it("trims the title", () => {
    expect(createTask("  write docs  ").title).toBe("write docs");
  });

  it("starts incomplete", () => {
    expect(createTask("ship it").done).toBe(false);
  });
});
`;

const FILTERS = `import type { Task } from "./task";

export type Filter = "all" | "active" | "done";

export function filterTasks(tasks: Task[], filter: Filter): Task[] {
  if (filter === "active") return tasks.filter((task) => !task.done);
  if (filter === "done") return tasks.filter((task) => task.done);
  return tasks;
}
`;

const RENDER_V2 = `import { filterTasks, type Filter } from "./filters";
import { listTasks, toggleTask } from "./store";

let activeFilter: Filter = "all";

export function renderApp(root: HTMLElement): void {
  const visible = filterTasks(listTasks(), activeFilter);

  root.innerHTML = \`
    <main>
      <h1>TaskFlow</h1>
      <nav>
        <button data-filter="all">All</button>
        <button data-filter="active">Active</button>
        <button data-filter="done">Done</button>
      </nav>
      <p data-empty hidden>No tasks yet. Add one to get started.</p>
      <ul class="task-list" data-list></ul>
    </main>
  \`;

  const list = root.querySelector("[data-list]");
  if (!list) return;

  for (const task of visible) {
    const item = document.createElement("li");
    item.className = "task";
    item.textContent = task.title;
    item.addEventListener("click", () => {
      toggleTask(task.id);
      renderApp(root);
    });
    list.append(item);
  }

  root.querySelectorAll("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      activeFilter = button.getAttribute("data-filter") as Filter;
      renderApp(root);
    });
  });
}
`;

const TASK_FIX = `export interface Task {
  id: string;
  title: string;
  done: boolean;
  createdAt: number;
}

export function createTask(title: string): Task {
  const trimmed = title.trim();
  if (trimmed.length === 0) {
    throw new Error("Task title cannot be empty");
  }
  return {
    id: crypto.randomUUID(),
    title: trimmed,
    done: false,
    createdAt: Date.now(),
  };
}
`;

const TASK_FIX_TEST = `import { describe, expect, it } from "vitest";
import { createTask } from "../src/task";

describe("createTask", () => {
  it("trims the title", () => {
    expect(createTask("  write docs  ").title).toBe("write docs");
  });

  it("rejects blank titles", () => {
    expect(() => createTask("   ")).toThrow("Task title cannot be empty");
  });

  it("starts incomplete", () => {
    expect(createTask("ship it").done).toBe(false);
  });
});
`;

const PRYA_NOTE = `# TaskFlow

TaskFlow is a small task manager used throughout the GitVerse lessons. It is
deliberately simple: plain TypeScript modules, no framework, and tests that run
with \`npm test\`.

> Maintained by the TaskFlow team. See CONTRIBUTING.md before opening a pull
> request; all changes need one review.
`;

interface SeedContext {
  sim: Simulation;
  clock: number;
}

function tick(ctx: SeedContext, minutes = 7): number {
  ctx.clock += minutes * MINUTE;
  return ctx.clock;
}

function developerById(sim: Simulation, id: string): DeveloperWorkspace {
  const developer = sim.developers.find((item) => item.id === id);
  if (!developer) throw new Error(`Seed developer missing: ${id}`);
  return developer;
}

function write(ctx: SeedContext, developerId: string, path: string, content: string) {
  const developer = developerById(ctx.sim, developerId);
  developer.repo.workingTree[path] = content;
}

function run(ctx: SeedContext, developerId: string, command: string, minutes = 7) {
  return runCommand(ctx.sim, command, {
    developerId,
    now: tick(ctx, minutes),
  });
}

function commitAll(ctx: SeedContext, developerId: string, message: string, minutes = 7) {
  run(ctx, developerId, "git add -A", 1);
  return run(ctx, developerId, `git commit -m "${message.replace(/"/g, '\\"')}"`, minutes);
}

function createSimulationShell(): Simulation {
  const mayaIdentity = { name: "Maya Chen", email: "maya@taskflow.dev" };
  const mayaRepo = emptyRepository(mayaIdentity, START);
  const maya: DeveloperWorkspace = {
    id: "dev-maya",
    name: "Maya Chen",
    email: mayaIdentity.email,
    role: "Lead engineer",
    color: "#3ee0a1",
    avatarSeed: "Maya Chen",
    repo: mayaRepo,
  };
  const leo: DeveloperWorkspace = {
    id: "dev-leo",
    name: "Leo Martins",
    email: "leo@taskflow.dev",
    role: "Backend engineer",
    color: "#6cb6ff",
    avatarSeed: "Leo Martins",
    repo: emptyRepository({ name: "Leo Martins", email: "leo@taskflow.dev" }, START + MINUTE),
  };
  const priya: DeveloperWorkspace = {
    id: "dev-priya",
    name: "Priya Nair",
    email: "priya@taskflow.dev",
    role: "Design engineer",
    color: "#f472b6",
    avatarSeed: "Priya Nair",
    repo: emptyRepository({ name: "Priya Nair", email: "priya@taskflow.dev" }, START + 2 * MINUTE),
  };

  return {
    id: "sim-taskflow",
    name: "TaskFlow team",
    projectName: "taskflow",
    description:
      "A small TypeScript task manager with three developers sharing one remote. Use it to practise daily Git workflows, conflicts and collaboration.",
    developers: [maya, leo, priya],
    activeDeveloperId: maya.id,
    remote: {
      name: REMOTE_NAME,
      url: REMOTE_URL,
      branches: {},
      commits: {},
      tags: {},
    },
    activity: [],
    pullRequests: [],
    createdAt: START,
  };
}

export function createSeedSimulation(): Simulation {
  const sim = createSimulationShell();
  const ctx: SeedContext = { sim, clock: START };

  run(ctx, "dev-maya", "git init", 1);
  run(ctx, "dev-maya", 'git config user.name "Maya Chen"', 1);
  run(ctx, "dev-maya", 'git config user.email "maya@taskflow.dev"', 1);

  write(ctx, "dev-maya", "README.md", README);
  write(ctx, "dev-maya", ".gitignore", GITIGNORE);
  write(ctx, "dev-maya", "package.json", PACKAGE_JSON);
  write(ctx, "dev-maya", "tsconfig.json", TSCONFIG);
  write(ctx, "dev-maya", "src/main.ts", MAIN);
  write(ctx, "dev-maya", "styles.css", STYLES);
  commitAll(ctx, "dev-maya", "chore: scaffold taskflow project", 12);

  write(ctx, "dev-maya", "src/task.ts", TASK_MODEL);
  write(ctx, "dev-maya", "src/store.ts", STORE);
  write(ctx, "dev-maya", "tests/task.test.ts", TASK_TEST);
  commitAll(ctx, "dev-maya", "feat: add task model and in-memory store", 18);

  write(ctx, "dev-maya", "src/render.ts", RENDER_V1);
  commitAll(ctx, "dev-maya", "feat: render the task list", 11);

  run(ctx, "dev-maya", `git remote add ${REMOTE_NAME} ${REMOTE_URL}`, 1);
  run(ctx, "dev-maya", `git push -u ${REMOTE_NAME} main`, 4);

  run(ctx, "dev-maya", "git switch -c feature/task-filters", 2);
  write(ctx, "dev-maya", "src/filters.ts", FILTERS);
  write(ctx, "dev-maya", "src/render.ts", RENDER_V2);
  commitAll(ctx, "dev-maya", "feat: filter tasks by status", 24);

  write(
    ctx,
    "dev-maya",
    "README.md",
    `${README}\n## Filters\n\nThe task list can show all tasks, only active tasks, or only completed\ntasks. Filters are pure functions and easy to unit test.\n`,
  );
  commitAll(ctx, "dev-maya", "docs: document task filters", 8);

  // Leo clones the shared remote and fixes a validation bug on main.
  const leo = developerById(sim, "dev-leo");
  leo.repo = cloneRepositoryFromRemote(
    sim.remote,
    REMOTE_NAME,
    { name: "Leo Martins", email: "leo@taskflow.dev" },
    tick(ctx, 6),
  );
  sim.activity.unshift({
    id: nextId("activity"),
    at: tick(ctx, 1),
    developerId: leo.id,
    developerName: leo.name,
    type: "clone",
    message: `Cloned ${REMOTE_URL} into taskflow`,
    branch: "main",
    commit: sim.remote.branches.main,
  });
  run(ctx, "dev-leo", 'git config user.name "Leo Martins"', 1);
  run(ctx, "dev-leo", 'git config user.email "leo@taskflow.dev"', 1);
  write(ctx, "dev-leo", "src/task.ts", TASK_FIX);
  write(ctx, "dev-leo", "tests/task.test.ts", TASK_FIX_TEST);
  commitAll(ctx, "dev-leo", "fix: reject blank task titles", 16);
  run(ctx, "dev-leo", "git push origin main", 4);

  // Priya documents contribution rules after cloning the same remote.
  const priya = developerById(sim, "dev-priya");
  priya.repo = cloneRepositoryFromRemote(
    sim.remote,
    REMOTE_NAME,
    { name: "Priya Nair", email: "priya@taskflow.dev" },
    tick(ctx, 9),
  );
  sim.activity.unshift({
    id: nextId("activity"),
    at: tick(ctx, 1),
    developerId: priya.id,
    developerName: priya.name,
    type: "clone",
    message: `Cloned ${REMOTE_URL} into taskflow`,
    branch: "main",
    commit: sim.remote.branches.main,
  });
  run(ctx, "dev-priya", 'git config user.name "Priya Nair"', 1);
  run(ctx, "dev-priya", 'git config user.email "priya@taskflow.dev"', 1);
  write(ctx, "dev-priya", "README.md", PRYA_NOTE);
  write(
    ctx,
    "dev-priya",
    "CONTRIBUTING.md",
    `# Contributing\n\n1. Create a branch: \`git switch -c feature/my-change\`\n2. Commit focused changes with a clear message.\n3. Push and open a pull request.\n4. Request a review from a teammate.\n`,
  );
  commitAll(ctx, "dev-priya", "docs: add contribution guide", 13);
  run(ctx, "dev-priya", "git push origin main", 5);

  // Maya fetches the team's work but keeps her feature branch in progress.
  run(ctx, "dev-maya", "git fetch origin", 3);
  run(ctx, "dev-maya", "git status", 1);

  const mayaRepo = developerById(sim, "dev-maya").repo;
  mayaRepo.config.aliases = {
    st: "status",
    co: "checkout",
    lg: "log --oneline --graph",
  };
  mayaRepo.ignore = [...mayaRepo.ignore, "coverage/"];

  const featureCommit = mayaRepo.branches["feature/task-filters"]?.commit;
  void featureCommit;
  const pullRequests: PullRequest[] = [
    {
      id: nextId("pr"),
      number: 12,
      title: "Add task filters",
      body:
        "Adds All / Active / Done filters to the task list. Pure helper in `src/filters.ts`, wired into render. Closes #9.",
      sourceBranch: "feature/task-filters",
      targetBranch: "main",
      authorId: "dev-maya",
      authorName: "Maya Chen",
      status: "open",
      createdAt: START + 3 * 60 * MINUTE,
      comments: [
        {
          id: nextId("comment"),
          authorId: "dev-leo",
          authorName: "Leo Martins",
          body: "Filter logic looks good. Can you add a test for the `done` path before we merge?",
          path: "src/filters.ts",
          line: 5,
          createdAt: START + 3 * 60 * MINUTE + 22 * MINUTE,
        },
      ],
    },
  ];
  void featureCommit;

  sim.pullRequests = pullRequests;
  sim.activeDeveloperId = "dev-maya";

  return sim;
}

/** Reset the shared remote and all workspaces back to the canonical fixture. */
export function createFreshSimulation(): Simulation {
  return createSeedSimulation();
}
