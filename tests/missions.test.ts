import { describe, expect, it } from "vitest";
import { challenges } from "@/lib/content/challenges";
import { scenarios } from "@/lib/content/scenarios";
import {
  MISSION_DEVELOPER,
  createMissionSimulation,
  evaluateMission,
  repoFor,
  type Mission,
} from "@/lib/content/missions";
import { runCommand } from "@/lib/git-engine/engine";
import { historyFrom } from "@/lib/git-engine/repository";
import type { InteractiveRebaseItem, Simulation } from "@/lib/git-engine/types";

function run(sim: Simulation, command: string, history: string[]) {
  const result = runCommand(sim, command, {
    history,
    developerId: MISSION_DEVELOPER,
    now: Date.UTC(2026, 3, 1, 9, 0, 0) + history.length * 60_000,
  });
  history.push(command);
  return result;
}

function resolveAutomaticStep(sim: Simulation, command: string): string | null {
  if (/^git cherry-pick <.*>$/.test(command)) {
    const repo = repoFor(sim);
    const tip = repo.branches["feature/hotfix"]?.commit;
    if (!tip) return null;
    const fix = historyFrom(repo, [tip])
      .find((commit) => /fix/i.test(commit.message) && !/experiment/i.test(commit.message));
    return fix ? `git cherry-pick ${fix.hash}` : null;
  }
  return command;
}

function resolveConflictFile(sim: Simulation, command: string) {
  const repo = repoFor(sim);
  if (command === "git add src/date.ts") {
    repo.workingTree["src/date.ts"] =
      "export const version = '1';\n" +
      "export function formatDate(value: Date): string {\n  return value.toISOString();\n}\n" +
      "export function parseDate(value: string): Date {\n  return new Date(value);\n}\n";
  }
  if (command === "git add src/render.ts") {
    const current = repo.workingTree["src/render.ts"] ?? "";
    repo.workingTree["src/render.ts"] = current.replace(
      /<<<<<<<[^\n]*\n([\s\S]*?)=======\n[\s\S]*?>>>>>>>[^\n]*\n/,
      "$1",
    );
  }
}

function applySolution(mission: Mission): Simulation {
  const sim = createMissionSimulation(mission);
  const history: string[] = [];

  for (const step of mission.solution) {
    if (!/^(git |echo )/.test(step.command) || step.command.includes("<")) {
      const resolved = resolveAutomaticStep(sim, step.command);
      if (!resolved) continue;
      step.command = resolved;
    }

    if (step.command === "git rebase -i HEAD~3") {
      const result = run(sim, step.command, history);
      const items = result.interactive?.items;
      if (!items) continue;
      const feat = items.find((item) => /^feat:/i.test(item.message));
      const rest = items.filter((item) => !/^feat:/i.test(item.message));
      const plan: InteractiveRebaseItem[] = feat
        ? [feat, ...rest.map((item) => ({ ...item, action: "squash" as const }))]
        : items;
      runCommand(sim, step.command, {
        history,
        developerId: MISSION_DEVELOPER,
        now: Date.now(),
        interactivePlan: plan,
      });
      continue;
    }

    resolveConflictFile(sim, step.command);
    run(sim, step.command, history);
  }

  return sim;
}

describe.each([
  ["scenario", scenarios],
  ["challenge", challenges],
])("%s solutions", (_kind, missions) => {
  for (const mission of missions) {
    it(`${mission.slug} passes every check`, () => {
      const sim = applySolution(mission);
      const result = evaluateMission(mission.checks, sim, repoFor(sim));
      expect(
        result.checks.filter((check) => !check.passed).map((check) => check.label),
      ).toEqual([]);
      expect(result.passed).toBe(true);
    });
  }
});
