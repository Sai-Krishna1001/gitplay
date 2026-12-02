import { computeXp, type LearningStore } from "@/lib/store/learning-store";
import type { Simulation } from "@/lib/git-engine/types";

export interface Achievement {
  id: string;
  name: string;
  description: string;
  tier: "bronze" | "silver" | "gold";
  icon: "spark" | "commit" | "branch" | "merge" | "cloud" | "shield" | "clock" | "graduation" | "flame" | "trophy";
  xp: number;
  progress: (state: AchievementContext) => { current: number; target: number };
}

export interface AchievementContext {
  learning: Pick<
    LearningStore,
    | "completedLessons"
    | "completedScenarios"
    | "solvedChallenges"
    | "interviewResults"
    | "bookmarks"
    | "lessonAnswers"
  >;
  sim: Simulation;
}

function totalCommits(sim: Simulation): number {
  return sim.developers.reduce((total, developer) => total + Object.keys(developer.repo.commits).length, 0);
}

function totalPushes(sim: Simulation): number {
  return sim.activity.filter((event) => event.type === "push").length;
}

export const achievements: Achievement[] = [
  {
    id: "first-steps",
    name: "First Steps",
    description: "Complete your first lesson.",
    tier: "bronze",
    icon: "spark",
    xp: 20,
    progress: ({ learning }) => ({ current: learning.completedLessons.length, target: 1 }),
  },
  {
    id: "scholar",
    name: "Git Scholar",
    description: "Complete every lesson in the curriculum.",
    tier: "gold",
    icon: "graduation",
    xp: 200,
    progress: ({ learning }) => ({ current: learning.completedLessons.length, target: 10 }),
  },
  {
    id: "quiz-master",
    name: "Quiz Master",
    description: "Answer five lesson quizzes.",
    tier: "silver",
    icon: "shield",
    xp: 80,
    progress: ({ learning }) => ({ current: Object.keys(learning.lessonAnswers).length, target: 5 }),
  },
  {
    id: "scenario-solver",
    name: "Incident Responder",
    description: "Resolve three real-world scenarios.",
    tier: "silver",
    icon: "clock",
    xp: 120,
    progress: ({ learning }) => ({ current: learning.completedScenarios.length, target: 3 }),
  },
  {
    id: "scenario-all",
    name: "On-Call Legend",
    description: "Resolve every scenario in the arena.",
    tier: "gold",
    icon: "trophy",
    xp: 250,
    progress: ({ learning }) => ({ current: learning.completedScenarios.length, target: 8 }),
  },
  {
    id: "challenger",
    name: "Challenger",
    description: "Solve your first challenge.",
    tier: "bronze",
    icon: "flame",
    xp: 40,
    progress: ({ learning }) => ({ current: learning.solvedChallenges.length, target: 1 }),
  },
  {
    id: "challenge-all",
    name: "Arena Champion",
    description: "Solve eight challenges.",
    tier: "gold",
    icon: "trophy",
    xp: 240,
    progress: ({ learning }) => ({ current: learning.solvedChallenges.length, target: 8 }),
  },
  {
    id: "committer",
    name: "Commit Machine",
    description: "Reach 30 commits across all developer workspaces.",
    tier: "bronze",
    icon: "commit",
    xp: 50,
    progress: ({ sim }) => ({ current: totalCommits(sim), target: 30 }),
  },
  {
    id: "collaborator",
    name: "Collaborator",
    description: "Push changes from two different developers.",
    tier: "silver",
    icon: "cloud",
    xp: 90,
    progress: ({ sim }) => ({
      current: new Set(sim.activity.filter((event) => event.type === "push").map((event) => event.developerId))
        .size,
      target: 2,
    }),
  },
  {
    id: "networked",
    name: "Ship It",
    description: "Push ten times across the simulation.",
    tier: "silver",
    icon: "cloud",
    xp: 100,
    progress: ({ sim }) => ({ current: totalPushes(sim), target: 10 }),
  },
  {
    id: "interview-ready",
    name: "Interview Ready",
    description: "Score 80% or higher in interview mode.",
    tier: "silver",
    icon: "shield",
    xp: 110,
    progress: ({ learning }) => ({
      current: learning.interviewResults.filter((result) => result.score / result.total >= 0.8).length,
      target: 1,
    }),
  },
  {
    id: "explorer",
    name: "Curious Mind",
    description: "Bookmark five reference entries or lessons.",
    tier: "bronze",
    icon: "spark",
    xp: 30,
    progress: ({ learning }) => ({ current: learning.bookmarks.length, target: 5 }),
  },
];

export const achievementTiers = {
  bronze: { label: "Bronze", color: "amber" as const },
  silver: { label: "Silver", color: "blue" as const },
  gold: { label: "Gold", color: "accent" as const },
};

export interface XpLevel {
  level: number;
  label: string;
  min: number;
  max: number;
}

const thresholds = [0, 150, 400, 800, 1300, 2000, 3000, 4500, 6500, 9000, 12000];

export function levelForXp(xp: number): XpLevel {
  let index = 0;
  for (let i = 0; i < thresholds.length; i += 1) {
    if (xp >= thresholds[i]) index = i;
  }
  const min = thresholds[index];
  const max = thresholds[index + 1] ?? min + 4000;
  return {
    level: index + 1,
    label: ["Novice", "Apprentice", "Practitioner", "Engineer", "Senior", "Staff", "Lead", "Architect", "Principal", "Fellow", "Legend"][index] ?? "Legend",
    min,
    max,
  };
}

export function achievementSummary(context: AchievementContext) {
  const xp = computeXp(context.learning) + context.learning.interviewResults.length * 25;
  const unlocked = achievements.filter((achievement) => {
    const { current, target } = achievement.progress(context);
    return current >= target;
  });
  return { xp, unlocked };
}
