"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Boxes,
  Check,
  Clock3,
  Cloud,
  Flame,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  GraduationCap,
  Lock,
  Shield,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import {
  achievements,
  achievementSummary,
  achievementTiers,
  levelForXp,
  type Achievement,
} from "@/lib/content/achievements";
import {
  computeXp,
  useLearning,
  XP_PER_CHALLENGE,
  XP_PER_LESSON,
  XP_PER_SCENARIO,
} from "@/lib/store/learning-store";
import { useSimulation } from "@/lib/store/simulation-store";
import { cn, pct } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";

const INTERVIEW_XP = 25;

const ICONS: Record<Achievement["icon"], typeof Sparkles> = {
  spark: Sparkles,
  commit: GitCommitHorizontal,
  branch: GitBranch,
  merge: GitMerge,
  cloud: Cloud,
  shield: Shield,
  clock: Clock3,
  graduation: GraduationCap,
  flame: Flame,
  trophy: Trophy,
};

const TIER_ORDER: Achievement["tier"][] = ["bronze", "silver", "gold"];

const TIER_STYLES: Record<
  Achievement["tier"],
  {
    card: string;
    icon: string;
    bar: string;
    dot: string;
  }
> = {
  bronze: {
    card: "border-amber/20 hover:border-amber/35 hover:shadow-[0_18px_44px_-38px_rgba(245,196,81,0.55)]",
    icon: "border-amber/30 bg-amber/10 text-amber",
    bar: "[&>div]:bg-amber",
    dot: "bg-amber",
  },
  silver: {
    card: "border-blue/20 hover:border-blue/35 hover:shadow-[0_18px_44px_-38px_rgba(108,182,255,0.55)]",
    icon: "border-blue/30 bg-blue/10 text-blue",
    bar: "[&>div]:bg-blue",
    dot: "bg-blue",
  },
  gold: {
    card: "border-accent/20 hover:border-accent/35 hover:shadow-[0_18px_44px_-38px_rgba(62,224,161,0.55)]",
    icon: "border-accent/30 bg-accent/10 text-accent",
    bar: "",
    dot: "bg-accent",
  },
};

function AchievementCard({
  achievement,
  current,
  target,
  unlocked,
}: {
  achievement: Achievement;
  current: number;
  target: number;
  unlocked: boolean;
}) {
  const Icon = ICONS[achievement.icon];
  const tier = achievementTiers[achievement.tier];
  const style = TIER_STYLES[achievement.tier];
  const shownCurrent = unlocked ? target : current;
  const remaining = Math.max(0, target - current);

  return (
    <Card
      className={cn(
        "relative overflow-hidden transition-[border-color,background-color,transform] duration-200",
        style.card,
        unlocked ? "bg-surface" : "bg-surface/70",
      )}
    >
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "relative grid size-10 shrink-0 place-items-center rounded-xl border",
              unlocked ? style.icon : "border-line bg-surface-2 text-ink-3",
            )}
            aria-hidden="true"
          >
            <Icon className="size-[18px]" />
            {!unlocked && (
              <span className="absolute -bottom-1 -right-1 grid size-4 place-items-center rounded-full border border-line bg-surface text-ink-3">
                <Lock className="size-2" />
              </span>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={tier.color}>{tier.label}</Badge>
              <Badge variant={unlocked ? "accent" : "ghost"}>
                {unlocked ? <Check /> : <Lock />}
                {unlocked ? "unlocked" : "locked"}
              </Badge>
            </div>
            <h3 className="mt-2 text-[13.5px] font-semibold tracking-[-0.01em] text-ink">
              {achievement.name}
            </h3>
            <p className="mt-1 text-[11.5px] leading-relaxed text-ink-2">
              {achievement.description}
            </p>
          </div>
        </div>

        <div className="mt-3.5">
          <div className="flex items-center justify-between gap-2 font-mono text-[9.5px]">
            <span className="text-ink-3">
              {unlocked ? "Complete" : `${remaining} to go`}
            </span>
            <span className="tabular-nums text-ink-2">
              {shownCurrent} / {target}
            </span>
          </div>
          <Progress
            value={unlocked ? 100 : pct(current, target)}
            className={cn("mt-1.5 h-1", style.bar)}
            aria-label={`${achievement.name} progress`}
          />
        </div>
      </CardContent>
    </Card>
  );
}

export function AchievementsView() {
  const sim = useSimulation((state) => state.sim);
  const completedLessons = useLearning((state) => state.completedLessons);
  const completedScenarios = useLearning((state) => state.completedScenarios);
  const solvedChallenges = useLearning((state) => state.solvedChallenges);
  const interviewResults = useLearning((state) => state.interviewResults);
  const bookmarks = useLearning((state) => state.bookmarks);
  const lessonAnswers = useLearning((state) => state.lessonAnswers);

  const learning = useMemo(
    () => ({
      completedLessons,
      completedScenarios,
      solvedChallenges,
      interviewResults,
      bookmarks,
      lessonAnswers,
    }),
    [
      completedLessons,
      completedScenarios,
      solvedChallenges,
      interviewResults,
      bookmarks,
      lessonAnswers,
    ],
  );

  const context = useMemo(() => ({ learning, sim }), [learning, sim]);
  const summary = useMemo(() => achievementSummary(context), [context]);
  const rows = useMemo(
    () =>
      achievements.map((achievement) => {
        const { current, target } = achievement.progress(context);
        return {
          achievement,
          current,
          target,
          unlocked: current >= target,
        };
      }),
    [context],
  );

  const level = levelForXp(summary.xp);
  const nextLevel = levelForXp(level.max);
  const atTopLevel = nextLevel.level === level.level;
  const levelPct = pct(summary.xp - level.min, level.max - level.min);
  const xpToNext = Math.max(0, level.max - summary.xp);

  const baseXp = computeXp(learning);
  // achievementSummary adds the interview bonus on top of computeXp; derive it so the
  // "accounted for" total always matches the XP shown in the level panel.
  const interviewXp = Math.max(0, summary.xp - baseXp);
  const unlockedRows = rows.filter((row) => row.unlocked);
  const lockedRows = rows.filter((row) => !row.unlocked);

  const xpSources = [
    {
      id: "lessons",
      label: "Complete a lesson",
      detail: `${completedLessons.length} completed`,
      each: XP_PER_LESSON,
      earned: completedLessons.length * XP_PER_LESSON,
      href: "/learn",
      icon: BookOpen,
      tone: "border-accent/25 bg-accent/10 text-accent",
    },
    {
      id: "scenarios",
      label: "Resolve a scenario",
      detail: `${completedScenarios.length} resolved`,
      each: XP_PER_SCENARIO,
      earned: completedScenarios.length * XP_PER_SCENARIO,
      href: "/scenarios",
      icon: Boxes,
      tone: "border-blue/25 bg-blue/10 text-blue",
    },
    {
      id: "challenges",
      label: "Solve a challenge",
      detail: `${solvedChallenges.length} solved`,
      each: XP_PER_CHALLENGE,
      earned: solvedChallenges.length * XP_PER_CHALLENGE,
      href: "/challenges",
      icon: Sparkles,
      tone: "border-amber/25 bg-amber/10 text-amber",
    },
    {
      id: "interview",
      label: "Finish an interview",
      detail: `${interviewResults.length} attempt${interviewResults.length === 1 ? "" : "s"}`,
      each: INTERVIEW_XP,
      earned: interviewXp,
      href: "/interview",
      icon: GraduationCap,
      tone: "border-violet/25 bg-violet/10 text-violet",
    },
  ];

  const tierRows = TIER_ORDER.map((tier) => {
    const tierAchievements = rows.filter((row) => row.achievement.tier === tier);
    return {
      tier,
      ...achievementTiers[tier],
      unlocked: tierAchievements.filter((row) => row.unlocked).length,
      total: tierAchievements.length,
    };
  });

  return (
    <div className="mx-auto max-w-[1160px] px-4 py-6 sm:px-6 sm:py-7">
      <section className="relative overflow-hidden rounded-2xl border border-line bg-surface/60 p-5 sm:p-7">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-[0.14]" />
        <div className="pointer-events-none absolute -right-24 -top-28 size-72 rounded-full bg-accent/10 blur-[90px]" />
        <div className="pointer-events-none absolute -bottom-36 left-1/3 size-72 rounded-full bg-amber/[0.07] blur-[100px]" />

        <div className="relative grid gap-6 lg:grid-cols-[1fr_310px] lg:items-end">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent">
                <Trophy /> {summary.unlocked.length} of {achievements.length} unlocked
              </Badge>
              <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-ink-3">
                Progress ledger
              </span>
            </div>
            <h1 className="mt-3 text-balance text-[27px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[33px]">
              Achievements
              <span className="text-gradient"> earned in the terminal.</span>
            </h1>
            <p className="mt-2 max-w-xl text-[12.5px] leading-relaxed text-ink-2">
              Every medal below is computed from your saved lessons, scenarios, challenges,
              interviews, bookmarks, and the live simulation. Nothing here is decorative progress.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-[9.5px] text-ink-3">
              <span>{completedLessons.length} lessons</span>
              <span className="text-line-strong">/</span>
              <span>{completedScenarios.length} scenarios</span>
              <span className="text-line-strong">/</span>
              <span>{solvedChallenges.length} challenges</span>
              <span className="text-line-strong">/</span>
              <span>{interviewResults.length} interviews</span>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-inset/75 p-4 backdrop-blur">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">Level {level.level}</p>
                <p className="mt-1 text-[15px] font-semibold text-ink">{level.label}</p>
              </div>
              <div className="text-right">
                <p className="font-mono text-[26px] font-semibold leading-none tracking-[-0.04em] text-ink">
                  {summary.xp}
                </p>
                <p className="mt-1 font-mono text-[8.5px] uppercase tracking-[0.16em] text-ink-3">
                  total XP
                </p>
              </div>
            </div>
            <Progress value={levelPct} className="mt-3.5" aria-label="Progress to next level" />
            <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-[9px] text-ink-3">
              <span>{summary.xp - level.min} / {level.max - level.min} XP</span>
              <span>{atTopLevel ? "top level" : `${xpToNext} XP → ${nextLevel.label}`}</span>
            </div>
            <Separator className="my-3" />
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-md border border-line bg-surface/60 px-1 py-1.5">
                <p className="font-mono text-[13px] text-ink">{unlockedRows.length}</p>
                <p className="text-[8px] uppercase tracking-[0.12em] text-ink-3">unlocked</p>
              </div>
              <div className="rounded-md border border-line bg-surface/60 px-1 py-1.5">
                <p className="font-mono text-[13px] text-ink">{lockedRows.length}</p>
                <p className="text-[8px] uppercase tracking-[0.12em] text-ink-3">locked</p>
              </div>
              <div className="rounded-md border border-line bg-surface/60 px-1 py-1.5">
                <p className="font-mono text-[13px] text-ink">{rows.filter((row) => row.achievement.tier === "gold" && row.unlocked).length}</p>
                <p className="text-[8px] uppercase tracking-[0.12em] text-ink-3">gold</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <section className="panel p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="eyebrow flex items-center gap-1.5">
                <Zap className="size-3" /> How to earn XP
              </p>
              <h2 className="mt-1.5 text-[15px] font-semibold tracking-[-0.01em] text-ink">
                Practice is the only source
              </h2>
            </div>
            <Badge variant="ghost">{baseXp + interviewXp} XP accounted for</Badge>
          </div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-3">
            XP is recalculated from completed work every time this page loads. There is no claim
            button and no XP for simply opening a page.
          </p>

          <ul className="mt-3 divide-y divide-line/70">
            {xpSources.map((source) => {
              const Icon = source.icon;
              return (
                <li key={source.id}>
                  <Link
                    href={source.href}
                    className="group flex items-center gap-3 py-2.5 transition-colors"
                  >
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-lg border",
                        source.tone,
                      )}
                      aria-hidden="true"
                    >
                      <Icon className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1 text-[12px] font-medium text-ink-2 group-hover:text-ink">
                        {source.label}
                        <ArrowRight className="size-2.5 opacity-0 transition-opacity group-hover:opacity-100" />
                      </span>
                      <span className="block text-[10.5px] text-ink-3">{source.detail}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-mono text-[11.5px] tabular-nums text-accent">
                        +{source.each} XP
                      </span>
                      <span className="block font-mono text-[9px] tabular-nums text-ink-3">
                        {source.earned} earned
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 border-t border-line/70 pt-3 font-mono text-[9px] leading-relaxed text-ink-3">
            Level thresholds are shared with the dashboard and sidebar. Achievements record
            milestones; the XP total above is exactly what the learning store computes.
          </p>
        </section>

        <section className="panel p-4 sm:p-5">
          <p className="eyebrow flex items-center gap-1.5">
            <Target className="size-3" /> Tier breakdown
          </p>
          <h2 className="mt-1.5 text-[15px] font-semibold tracking-[-0.01em] text-ink">
            {unlockedRows.length === 0 ? "Your first medal is close" : "Medals by difficulty"}
          </h2>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-3">
            Tier colors group the milestones by intended difficulty. Each bar counts how many
            medals in that tier you have unlocked.
          </p>

          <div className="mt-4 space-y-3">
            {tierRows.map((tier) => (
              <div key={tier.tier}>
                <div className="flex items-center gap-2">
                  <span className={cn("size-1.5 rounded-full", TIER_STYLES[tier.tier].dot)} />
                  <span className="text-[11.5px] text-ink-2">{tier.label}</span>
                  <span className="ml-auto font-mono text-[9.5px] tabular-nums text-ink-3">
                    {tier.unlocked}/{tier.total}
                  </span>
                </div>
                <Progress
                  value={pct(tier.unlocked, tier.total)}
                  className={cn("mt-1.5 h-1", TIER_STYLES[tier.tier].bar)}
                  aria-label={`${tier.label} achievements unlocked`}
                />
              </div>
            ))}
          </div>

          <Separator className="my-4" />

          <div className="rounded-xl border border-accent/15 bg-accent/[0.04] p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-accent">
              <GraduationCap className="size-3.5" /> Interview Ready
            </p>
            <p className="mt-1 text-[10.5px] leading-relaxed text-ink-3">
              Score 80% or higher in interview mode to unlock the silver interview medal.
            </p>
            <Button variant="secondary" size="sm" className="mt-2.5 w-full" asChild>
              <Link href="/interview">
                Start an interview <ArrowRight className="size-3" />
              </Link>
            </Button>
          </div>
        </section>
      </div>

      <section className="mt-5" aria-labelledby="unlocked-heading">
        <div className="mb-2.5 flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow flex items-center gap-1.5">
              <Check className="size-3" /> Unlocked
            </p>
            <h2 id="unlocked-heading" className="mt-1 text-[16px] font-semibold text-ink">
              {unlockedRows.length === 0
                ? "No achievements yet"
                : `${unlockedRows.length} milestone${unlockedRows.length === 1 ? "" : "s"} reached`}
            </h2>
          </div>
          <span className="font-mono text-[9.5px] text-ink-3">
            {summary.unlocked.length}/{achievements.length}
          </span>
        </div>

        {unlockedRows.length === 0 ? (
          <div className="panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
              <Sparkles className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-medium text-ink">Complete one lesson to begin.</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-ink-3">
                First Steps unlocks at one completed lesson, and completing that lesson adds
                +60 XP to the ledger.
              </p>
            </div>
            <Button size="sm" asChild>
              <Link href="/learn">
                Open the learning path <ArrowRight className="size-3" />
              </Link>
            </Button>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {unlockedRows.map((row) => (
              <li key={row.achievement.id}>
                <AchievementCard {...row} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6" aria-labelledby="locked-heading">
        <div className="mb-2.5 flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow flex items-center gap-1.5">
              <Lock className="size-3" /> Locked
            </p>
            <h2 id="locked-heading" className="mt-1 text-[16px] font-semibold text-ink">
              {lockedRows.length === 0 ? "Everything is unlocked" : "Still in progress"}
            </h2>
          </div>
          <span className="font-mono text-[9.5px] text-ink-3">
            {lockedRows.length}/{achievements.length}
          </span>
        </div>

        {lockedRows.length === 0 ? (
          <div className="panel flex items-center gap-3 border-accent/20 bg-accent/[0.04] p-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
              <Trophy className="size-4" />
            </span>
            <div>
              <p className="text-[12.5px] font-medium text-ink">All achievements unlocked.</p>
              <p className="mt-0.5 text-[11px] text-ink-3">
                The full ledger is complete — keep practicing to hold your level.
              </p>
            </div>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {lockedRows.map((row) => (
              <li key={row.achievement.id}>
                <AchievementCard {...row} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
