import { runCommand } from "@/lib/git-engine/engine";
import { createFreshSimulation } from "@/lib/git-engine/seed";
import { getStatus, headCommitHash, historyFrom, isAncestor } from "@/lib/git-engine/repository";
import type {
  GitRepository,
  Simulation,
  ValidationCheck,
  ValidationResult,
} from "@/lib/git-engine/types";

export interface MissionCheck {
  id: string;
  label: string;
  check: (sim: Simulation, repo: GitRepository) => boolean;
  hint?: string;
}

export interface MissionSolution {
  command: string;
  note: string;
}

export interface Mission {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: string;
  difficulty: "Starter" | "Intermediate" | "Advanced" | "Expert";
  minutes: number;
  description: string;
  context: string;
  objective: string;
  prepare: (sim: Simulation) => void;
  checks: MissionCheck[];
  hints: string[];
  solution: MissionSolution[];
}

export const MISSION_DEVELOPER = "dev-maya";

let clock = Date.UTC(2026, 2, 2, 10, 0, 0);

function stamp(): number {
  clock += 6 * 60_000;
  return clock;
}

export function runAs(sim: Simulation, developerId: string, command: string) {
  return runCommand(sim, command, { developerId, now: stamp() });
}

export function writeAs(sim: Simulation, developerId: string, path: string, content: string) {
  const developer = sim.developers.find((item) => item.id === developerId);
  if (!developer) throw new Error(`Unknown developer ${developerId}`);
  developer.repo.workingTree[path] = content;
}

export function removeAs(sim: Simulation, developerId: string, path: string) {
  const developer = sim.developers.find((item) => item.id === developerId);
  if (!developer) throw new Error(`Unknown developer ${developerId}`);
  delete developer.repo.workingTree[path];
}

export function commitAs(sim: Simulation, developerId: string, message: string) {
  runAs(sim, developerId, "git add -A");
  return runAs(sim, developerId, `git commit -m "${message.replace(/"/g, '\\"')}"`);
}

export function syncMain(sim: Simulation, developerId = MISSION_DEVELOPER) {
  runAs(sim, developerId, "git switch main");
  const developer = sim.developers.find((item) => item.id === developerId);
  if (developer?.repo.branches.main?.upstream) {
    runAs(sim, developerId, "git pull origin main");
  }
}

export function repoFor(sim: Simulation, developerId = MISSION_DEVELOPER): GitRepository {
  const developer =
    sim.developers.find((item) => item.id === developerId) ??
    sim.developers.find((item) => item.id === sim.activeDeveloperId) ??
    sim.developers[0];
  if (!developer) throw new Error("Simulation has no developers");
  return developer.repo;
}

export function headIsClean(repo: GitRepository): boolean {
  return getStatus(repo).clean;
}

export function headMessage(repo: GitRepository): string {
  const head = headCommitHash(repo);
  return head ? repo.commits[head]?.message ?? "" : "";
}

export function hasCommitMatching(
  repo: GitRepository,
  predicate: (message: string) => boolean,
  start?: string | null,
): boolean {
  const from = start ?? headCommitHash(repo);
  if (!from) return false;
  return historyFrom(repo, [from], { limit: 500 }).some((commit) => predicate(commit.message));
}

export function branchIsAheadOf(repo: GitRepository, branch: string, base: string): boolean {
  const tip = repo.branches[branch]?.commit;
  const baseTip = repo.branches[base]?.commit;
  if (!tip || !baseTip) return false;
  return isAncestor(repo, baseTip, tip);
}

export function mergeCommitOn(repo: GitRepository, branch: string): boolean {
  const tip = repo.branches[branch]?.commit;
  if (!tip) return false;
  return historyFrom(repo, [tip], { limit: 200 }).some((commit) => commit.parents.length > 1);
}

export function evaluateMission(
  checks: MissionCheck[],
  sim: Simulation,
  repo: GitRepository,
): ValidationResult {
  const results: ValidationCheck[] = checks.map((check) => ({
    id: check.id,
    label: check.label,
    passed: safeCheck(check, sim, repo),
    detail: check.hint,
  }));
  return { passed: results.every((check) => check.passed), checks: results };
}

function safeCheck(check: MissionCheck, sim: Simulation, repo: GitRepository): boolean {
  try {
    return check.check(sim, repo);
  } catch {
    return false;
  }
}

export function createMissionSimulation(mission: Mission): Simulation {
  const sim = createFreshSimulation();
  mission.prepare(sim);
  sim.activeDeveloperId = MISSION_DEVELOPER;
  return sim;
}
