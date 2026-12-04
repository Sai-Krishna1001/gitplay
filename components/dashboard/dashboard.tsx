"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  Boxes,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  Cloud,
  Gamepad2,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  Sparkles,
  Swords,
  Target,
  TerminalSquare,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { useSimulation } from "@/lib/store/simulation-store";
import { useLearning, computeXp } from "@/lib/store/learning-store";
import { lessons } from "@/lib/content/lessons";
import { scenarios } from "@/lib/content/scenarios";
import { challenges } from "@/lib/content/challenges";
import { achievements, levelForXp } from "@/lib/content/achievements";
import { initials, pct, relativeTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { JourneyMap } from "@/components/dashboard/journey-map";
import { QuestMap } from "@/components/dashboard/quest-map";
import { HowToPlay } from "@/components/dashboard/how-to-play";

const ACTIVITY_STYLES: Record<string, { icon: typeof GitCommitHorizontal; className: string }> = {
  commit: { icon: GitCommitHorizontal, className: "text-accent bg-accent/10 border-accent/20" },
  push: { icon: Cloud, className: "text-blue bg-blue/10 border-blue/20" },
  pull: { icon: Cloud, className: "text-blue bg-blue/10 border-blue/20" },
  fetch: { icon: Cloud, className: "text-blue bg-blue/10 border-blue/20" },
  merge: { icon: GitMerge, className: "text-violet bg-violet/10 border-violet/20" },
  rebase: { icon: GitCommitHorizontal, className: "text-violet bg-violet/10 border-violet/20" },
  branch: { icon: GitBranch, className: "text-amber bg-amber/10 border-amber/20" },
  conflict: { icon: CircleDot, className: "text-red bg-red/10 border-red/20" },
  clone: { icon: Cloud, className: "text-blue bg-blue/10 border-blue/20" },
  reset: { icon: GitCommitHorizontal, className: "text-red bg-red/10 border-red/20" },
  revert: { icon: GitCommitHorizontal, className: "text-amber bg-amber/10 border-amber/20" },
  stash: { icon: Boxes, className: "text-amber bg-amber/10 border-amber/20" },
};

const MODE_STYLES = {
  learn: {
    icon: BookOpen,
    iconClass: "border-accent/25 bg-accent/10 text-accent",
    glow: "from-accent/[0.09]",
    cta: "text-accent",
  },
  arena: {
    icon: Swords,
    iconClass: "border-amber/25 bg-amber/10 text-amber",
    glow: "from-amber/[0.08]",
    cta: "text-amber",
  },
  sandbox: {
    icon: TerminalSquare,
    iconClass: "border-blue/25 bg-blue/10 text-blue",
    glow: "from-blue/[0.08]",
    cta: "text-blue",
  },
} as const;

function MiniStat({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: typeof Zap;
  label: string;
  value: string | number;
  hint: string;
  tone: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-line bg-surface/60 px-3 py-2.5">
      <div className="flex items-center gap-1.5">
        <Icon className={`size-3 ${tone}`} />
        <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-3">{label}</p>
      </div>
      <p className="mt-1 text-[17px] font-semibold leading-none tracking-tight text-ink">{value}</p>
      <p className="mt-1 truncate text-[9px] text-ink-3">{hint}</p>
    </div>
  );
}

export function Dashboard() {
  const router = useRouter();
  const sim = useSimulation((state) => state.sim);
  const run = useSimulation((state) => state.run);

  const completedLessons = useLearning((state) => state.completedLessons);
  const completedScenarios = useLearning((state) => state.completedScenarios);
  const solvedChallenges = useLearning((state) => state.solvedChallenges);
  const interviewResults = useLearning((state) => state.interviewResults);
  const bookmarks = useLearning((state) => state.bookmarks);
  const lessonAnswers = useLearning((state) => state.lessonAnswers);

  const active =
    sim.developers.find((developer) => developer.id === sim.activeDeveloperId) ?? sim.developers[0];
  const xp = computeXp({ completedLessons, completedScenarios, solvedChallenges });
  const level = levelForXp(xp);
  const completedQuests =
    completedLessons.length + completedScenarios.length + solvedChallenges.length;
  const totalQuests = lessons.length + scenarios.length + challenges.length;
  const questPct = pct(completedQuests, totalQuests);

  const lessonNext = lessons.find((lesson) => !completedLessons.includes(lesson.id)) ?? lessons[0];
  const challengeNext =
    challenges.find((challenge) => !solvedChallenges.includes(challenge.id)) ?? challenges[0];
  const scenarioNext =
    scenarios.find((scenario) => !completedScenarios.includes(scenario.id)) ?? scenarios[0];
  const challengeSolved = solvedChallenges.includes(challengeNext.id);

  const achievementContext = {
    learning: {
      completedLessons,
      completedScenarios,
      solvedChallenges,
      interviewResults,
      bookmarks,
      lessonAnswers,
    },
    sim,
  };
  const achievementProgress = achievements.map((achievement) => {
    const result = achievement.progress(achievementContext);
    return {
      achievement,
      current: result.current,
      target: result.target,
      ratio: result.target > 0 ? result.current / result.target : 0,
    };
  });
  const unlockedAchievements = achievementProgress.filter((item) => item.ratio >= 1);
  const nextAchievements = achievementProgress
    .filter((item) => item.ratio < 1)
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, 3);

  const totalCommits = sim.developers.reduce(
    (total, developer) => total + Object.keys(developer.repo.commits).length,
    0,
  );
  const openPrs = sim.pullRequests.filter((pr) => pr.status === "open" || pr.status === "approved");
  const activity = [...sim.activity].sort((a, b) => b.at - a.at).slice(0, 6);
  const isNewPlayer = completedQuests === 0;

  function quickCommand(command: string) {
    run(command);
    router.push("/playground");
  }

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-5 sm:px-6 sm:py-7">
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-3xl border border-line bg-surface/55 p-5 shadow-[0_40px_120px_-60px_rgba(0,0,0,0.9)] sm:p-7"
      >
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-[0.16]" />
        <div className="pointer-events-none absolute -right-24 -top-36 size-80 animate-aurora rounded-full bg-accent/15 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-44 left-1/4 size-80 animate-aurora rounded-full bg-violet/15 blur-[110px] [animation-delay:-8s]" />
        <div className="pointer-events-none absolute right-1/3 top-8 size-1.5 animate-float rounded-full bg-accent/70 shadow-[0_0_14px_var(--accent)]" />
        <div className="pointer-events-none absolute bottom-16 left-10 size-1 animate-float rounded-full bg-blue/70 shadow-[0_0_12px_var(--blue)] [animation-delay:-3s]" />

        <div className="relative grid gap-6 lg:grid-cols-[1.04fr_0.96fr] lg:items-center lg:gap-8">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="grid size-9 place-items-center rounded-xl border border-white/10 text-[11px] font-semibold text-[#07100c] shadow-[0_8px_24px_-12px_rgba(0,0,0,0.8)]"
                style={{ background: active.color }}
              >
                {initials(active.name)}
              </span>
              <div className="mr-1">
                <p className="text-[12px] font-medium leading-tight text-ink">
                  Playing as {active.name}
                </p>
                <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-3">
                  {active.role} · {level.label}
                </p>
              </div>
              <Badge variant="accent">
                <span className="size-1.5 animate-soft-pulse rounded-full bg-accent" />
                Simulation online
              </Badge>
            </div>

            <h1 className="mt-4 text-balance text-[30px] font-semibold leading-[1.04] tracking-[-0.04em] text-ink sm:text-[40px]">
              Your Git{" "}
              <span className="text-gradient">adventure</span>{" "}
              {isNewPlayer ? "starts here." : "continues here."}
            </h1>
            <p className="mt-2.5 max-w-xl text-[12.5px] leading-relaxed text-ink-2">
              Clear quests, type real commands, and watch commits, branches, and merges come alive.
              No setup, no fear — every action is reversible.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button size="lg" asChild>
                <Link href={`/learn/${lessonNext.slug}`}>
                  <Gamepad2 /> {isNewPlayer ? "Start your first quest" : "Continue quest"}
                </Link>
              </Button>
              <HowToPlay nextHref={`/learn/${lessonNext.slug}`} />
              <Button variant="ghost" size="lg" asChild>
                <Link href="/playground">
                  <TerminalSquare /> Open sandbox
                </Link>
              </Button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <MiniStat
                icon={Zap}
                label="Level"
                value={level.level}
                hint={level.label}
                tone="text-accent"
              />
              <MiniStat
                icon={Sparkles}
                label="Quest XP"
                value={xp}
                hint={`${Math.max(0, level.max - xp)} XP to next level`}
                tone="text-violet"
              />
              <MiniStat
                icon={Target}
                label="Quests"
                value={`${completedQuests}/${totalQuests}`}
                hint={`${questPct}% of the campaign`}
                tone="text-amber"
              />
              <MiniStat
                icon={Trophy}
                label="Badges"
                value={`${unlockedAchievements.length}/${achievements.length}`}
                hint="collect them all"
                tone="text-blue"
              />
            </div>
          </div>

          <JourneyMap completed={completedQuests} total={totalQuests} />
        </div>
      </motion.section>

      <section className="mt-4 grid gap-2.5 md:grid-cols-3">
        {[
          {
            key: "learn" as const,
            href: "/learn",
            kicker: "Campaign",
            title: "Learn the moves",
            body: "Short, visual lessons that explain what Git is actually doing behind the scenes.",
            meta: `${completedLessons.length}/${lessons.length} lessons cleared`,
            cta: "Continue path",
          },
          {
            key: "arena" as const,
            href: "/challenges",
            kicker: "Arena",
            title: "Prove your skills",
            body: "Bite-sized challenges checked against a real repository, not a multiple-choice quiz.",
            meta: `${solvedChallenges.length}/${challenges.length} challenges solved`,
            cta: "Enter arena",
          },
          {
            key: "sandbox" as const,
            href: "/playground",
            kicker: "Sandbox",
            title: "Free play",
            body: "A full repo, editor, commit graph, and terminal. Experiment with zero risk.",
            meta: "Real simulation",
            cta: "Open terminal",
          },
        ].map((mode, index) => {
          const style = MODE_STYLES[mode.key];
          const Icon = style.icon;
          return (
            <motion.article
              key={mode.key}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08 + index * 0.06 }}
              whileHover={{ y: -3 }}
              className="min-w-0"
            >
              <Link
                href={mode.href}
                className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface/60 p-4 transition-colors hover:border-line-strong"
              >
                <div
                  className={`pointer-events-none absolute inset-0 bg-linear-to-br ${style.glow} via-transparent to-transparent opacity-80`}
                />
                <div className="relative flex items-start justify-between">
                  <span className={`grid size-9 place-items-center rounded-xl border ${style.iconClass}`}>
                    <Icon className="size-4" />
                  </span>
                  <ArrowUpRight className="size-3.5 text-ink-3 transition-colors group-hover:text-ink" />
                </div>
                <p className="relative mt-3 font-mono text-[8px] uppercase tracking-[0.18em] text-ink-3">
                  {mode.kicker}
                </p>
                <h2 className="relative mt-0.5 text-[15px] font-semibold tracking-[-0.01em] text-ink">
                  {mode.title}
                </h2>
                <p className="relative mt-1.5 text-[11px] leading-relaxed text-ink-3">{mode.body}</p>
                <div className="relative mt-auto flex items-center justify-between gap-2 pt-4">
                  <span className="font-mono text-[9px] text-ink-3">{mode.meta}</span>
                  <span className={`flex items-center gap-1 text-[10.5px] font-medium ${style.cta}`}>
                    {mode.cta} <ArrowRight className="size-3" />
                  </span>
                </div>
              </Link>
            </motion.article>
          );
        })}
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <div className="min-w-0 space-y-4">
          <QuestMap />

          <section className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Users className="size-3.5 text-blue" />
                <h2 className="text-[12px] font-medium text-ink">Party log</h2>
                <span className="flex items-center gap-1 rounded-full border border-accent/20 bg-accent/[0.06] px-1.5 py-0.5 font-mono text-[7.5px] uppercase tracking-[0.12em] text-accent">
                  <span className="size-1 rounded-full bg-accent" /> live
                </span>
              </div>
              <Button variant="ghost" size="sm" className="h-6 text-[10px] text-ink-3" asChild>
                <Link href="/collaboration">
                  Team view <ArrowUpRight className="size-3" />
                </Link>
              </Button>
            </div>
            <div className="divide-y divide-line/70">
              {activity.length === 0 && (
                <p className="px-4 py-6 text-center text-[11px] text-ink-3">
                  No activity yet. Make a commit to start the log.
                </p>
              )}
              {activity.map((event) => {
                const style = ACTIVITY_STYLES[event.type] ?? ACTIVITY_STYLES.commit;
                const Icon = style.icon;
                return (
                  <div key={event.id} className="flex items-center gap-2.5 px-4 py-2">
                    <span
                      className={`grid size-6 shrink-0 place-items-center rounded-md border ${style.className}`}
                    >
                      <Icon className="size-3" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] text-ink-2">
                        <span className="text-ink">{event.developerName}</span> {event.message}
                      </p>
                      <p className="font-mono text-[8.5px] text-ink-3">
                        {event.branch ? `${event.branch} · ` : ""}
                        {relativeTime(event.at)}
                      </p>
                    </div>
                    {event.commit && (
                      <span className="font-mono text-[8.5px] text-ink-3">{event.commit.slice(0, 7)}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.12 }}
            className="relative overflow-hidden rounded-2xl border border-amber/25 bg-amber/[0.045] p-4"
          >
            <div className="pointer-events-none absolute -right-12 -top-14 size-36 rounded-full bg-amber/15 blur-[55px]" />
            <div className="relative flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-amber/90">
                <Sparkles className="size-3" /> Featured quest
              </p>
              <Badge variant="amber" className="animate-shine">
                +150 XP
              </Badge>
            </div>
            <h2 className="relative mt-2 text-[18px] font-semibold leading-snug tracking-[-0.02em] text-ink">
              {challengeNext.title}
            </h2>
            <p className="relative mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-ink-2">
              {challengeNext.description}
            </p>
            <div className="relative mt-2.5 flex flex-wrap items-center gap-1.5">
              <Badge variant="amber">{challengeNext.difficulty}</Badge>
              <Badge variant="ghost">{challengeNext.category}</Badge>
              <Badge variant="ghost">{challengeNext.minutes} min</Badge>
            </div>
            <Button className="relative mt-3.5 w-full" asChild>
              <Link href={`/challenges/${challengeNext.slug}`}>
                {challengeSolved ? "Replay quest" : "Accept quest"}
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
            <p className="relative mt-2 flex items-center justify-center gap-1.5 font-mono text-[8.5px] text-ink-3">
              <CheckCircle2 className="size-2.5 text-accent" />
              Checked against a real repository
            </p>
          </motion.section>

          <section className="panel p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
                <Trophy className="size-3 text-accent" /> Next rewards
              </p>
              <span className="font-mono text-[9px] text-ink-3">
                {unlockedAchievements.length}/{achievements.length}
              </span>
            </div>
            <Progress
              value={pct(unlockedAchievements.length, achievements.length)}
              className="mt-2 h-1"
            />
            <div className="mt-3 space-y-3">
              {nextAchievements.map((entry) => (
                <div key={entry.achievement.id}>
                  <div className="flex items-center gap-2">
                    <Award className="size-3 text-ink-3" />
                    <span className="truncate text-[10.5px] text-ink-2">{entry.achievement.name}</span>
                    <span className="ml-auto shrink-0 font-mono text-[8.5px] text-ink-3">
                      {Math.min(entry.current, entry.target)}/{entry.target}
                    </span>
                  </div>
                  <Progress value={pct(entry.current, entry.target)} className="mt-1 h-1" />
                </div>
              ))}
              {nextAchievements.length === 0 && (
                <p className="text-[10.5px] leading-relaxed text-ink-3">
                  Every badge is unlocked. You are a genuine Git legend.
                </p>
              )}
            </div>
            <Button size="sm" variant="secondary" className="mt-3 w-full" asChild>
              <Link href="/achievements">
                <Trophy className="size-3" /> Open trophy case
              </Link>
            </Button>
          </section>

          <section className="panel p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
                <Users className="size-3 text-blue" /> Your party
              </p>
              <span className="font-mono text-[9px] text-ink-3">{openPrs.length} open PRs</span>
            </div>
            <div className="mt-3 space-y-2.5">
              {sim.developers.map((developer) => {
                const isActive = developer.id === sim.activeDeveloperId;
                return (
                  <div key={developer.id} className="flex items-center gap-2.5">
                    <span
                      className="grid size-7 shrink-0 place-items-center rounded-lg text-[9px] font-semibold text-[#07100c]"
                      style={{ background: developer.color }}
                    >
                      {initials(developer.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] text-ink">
                        {developer.name}
                        {isActive && <span className="ml-1 text-[8.5px] text-accent">you</span>}
                      </p>
                      <p className="truncate font-mono text-[8px] uppercase tracking-[0.1em] text-ink-3">
                        {developer.role} · {Object.keys(developer.repo.branches).length} branches
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[8.5px] text-ink-3">
                      {Object.keys(developer.repo.commits).length} commits
                    </span>
                  </div>
                );
              })}
            </div>
            <Separator className="my-3" />
            <p className="flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.12em] text-ink-3">
              <GitPullRequest className="size-2.5 text-amber" />
              {openPrs[0] ? `#${openPrs[0].number} ${openPrs[0].title}` : "No reviews waiting"}
            </p>
            <Button size="sm" variant="ghost" className="mt-2 w-full" asChild>
              <Link href="/collaboration">
                Open team view <ChevronRight className="size-3" />
              </Link>
            </Button>
          </section>

          <section className="panel p-4">
            <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
              <GitBranch className="size-3 text-violet" /> Next incident
            </p>
            <h3 className="mt-2 text-[13.5px] font-semibold text-ink">{scenarioNext.title}</h3>
            <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-ink-2">
              {scenarioNext.description}
            </p>
            <div className="mt-2 flex items-center gap-1.5">
              <Badge variant="violet">{scenarioNext.difficulty}</Badge>
              <Badge variant="ghost">{scenarioNext.minutes} min</Badge>
            </div>
            <Button size="sm" variant="secondary" className="mt-3 w-full" asChild>
              <Link href={`/scenarios/${scenarioNext.slug}`}>
                Enter scenario <ArrowRight className="size-3" />
              </Link>
            </Button>
          </section>

          <section className="rounded-xl border border-line bg-surface/40 p-3.5">
            <p className="flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.16em] text-ink-3">
              <TerminalSquare className="size-3 text-accent" /> Try a command
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {["git status", "git log --oneline --graph --all", "git branch -vv"].map((command) => (
                <button
                  key={command}
                  type="button"
                  onClick={() => quickCommand(command)}
                  className="rounded-md border border-line bg-inset px-1.5 py-1 font-mono text-[9px] text-ink-2 transition-colors hover:border-accent/30 hover:bg-accent/[0.06] hover:text-accent"
                >
                  {command}
                </button>
              ))}
            </div>
            <p className="mt-2 font-mono text-[8px] text-ink-3">
              {totalCommits} commits across your team · ⌘K for more
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
