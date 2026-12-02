"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Boxes,
  ChevronRight,
  CircleDot,
  Cloud,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  GraduationCap,
  Play,
  Sparkles,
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
import { levelForXp } from "@/lib/content/achievements";
import { getStatus, headCommitHash, upstreamStatus } from "@/lib/git-engine/repository";
import { describeHead } from "@/lib/git-engine/engine";
import { shortHash } from "@/lib/git-engine/hash";
import { formatDateTime, initials, pct, relativeTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";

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

function Stat({
  label,
  value,
  hint,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string | number;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: string;
}) {
  return (
    <div className="panel flex items-start gap-3 p-3.5">
      <div className={`grid size-8 shrink-0 place-items-center rounded-lg border ${accent ?? "border-line bg-surface-2 text-ink-2"}`}>
        <Icon className="size-4" />
      </div>
      <div className="min-w-0">
        <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">{label}</p>
        <p className="mt-0.5 text-[19px] font-semibold leading-none tracking-tight text-ink">{value}</p>
        <p className="mt-1 truncate text-[10px] text-ink-3">{hint}</p>
      </div>
    </div>
  );
}

export function Dashboard() {
  const router = useRouter();
  const sim = useSimulation((state) => state.sim);
  const run = useSimulation((state) => state.run);
  const active =
    sim.developers.find((developer) => developer.id === sim.activeDeveloperId) ?? sim.developers[0];
  const repo = active.repo;
  const status = getStatus(repo);
  const aheadBehind = upstreamStatus(repo);
  const head = headCommitHash(repo);

  const completedLessons = useLearning((state) => state.completedLessons);
  const completedScenarios = useLearning((state) => state.completedScenarios);
  const solvedChallenges = useLearning((state) => state.solvedChallenges);
  const interviewResults = useLearning((state) => state.interviewResults);

  const xp = computeXp({
    completedLessons,
    completedScenarios,
    solvedChallenges,
  });
  const level = levelForXp(xp);
  const nextLesson = lessons.find((lesson) => !completedLessons.includes(lesson.id)) ?? lessons[0];
  const nextScenario = scenarios.find((scenario) => !completedScenarios.includes(scenario.id)) ?? scenarios[0];
  const nextChallenge =
    challenges.find((challenge) => !solvedChallenges.includes(challenge.id)) ?? challenges[0];
  const lessonProgress = pct(completedLessons.length, lessons.length);
  const openPrs = sim.pullRequests.filter((pr) => pr.status === "open" || pr.status === "approved");
  const totalCommits = sim.developers.reduce(
    (total, developer) => total + Object.keys(developer.repo.commits).length,
    0,
  );
  const activity = [...sim.activity].sort((a, b) => b.at - a.at).slice(0, 7);

  function quickCommand(command: string) {
    run(command);
    router.push("/playground");
  }

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-5 sm:px-6 sm:py-7">
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-2xl border border-line bg-surface/60 p-5 sm:p-7"
      >
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-[0.18]" />
        <div className="pointer-events-none absolute -right-24 -top-32 size-72 rounded-full bg-accent/10 blur-[90px]" />
        <div className="pointer-events-none absolute -bottom-40 left-1/3 size-72 rounded-full bg-violet/10 blur-[100px]" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent">Simulation online</Badge>
              <span className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.16em] text-ink-3">
                <span className="size-1.5 animate-soft-pulse rounded-full bg-accent" />
                {sim.name}
              </span>
            </div>
            <h1 className="mt-3 text-balance text-[26px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[32px]">
              Master Git by doing,
              <span className="text-gradient"> not memorising.</span>
            </h1>
            <p className="mt-2 max-w-xl text-[12.5px] leading-relaxed text-ink-2">
              A real simulation engine with files, an index, commits, branches, and remotes. Every command
              changes a repository — no canned output, no fake animations.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button asChild>
                <Link href="/playground">
                  <TerminalSquare /> Open playground
                </Link>
              </Button>
              <Button variant="secondary" asChild>
                <Link href={`/learn/${nextLesson.slug}`}>
                  <BookOpen /> {completedLessons.length === 0 ? "Start learning" : "Continue learning"}
                </Link>
              </Button>
              <span className="ml-1 hidden font-mono text-[9.5px] text-ink-3 sm:inline">
                ⌘K for the command palette
              </span>
            </div>
          </div>

          <div className="w-full max-w-[270px] shrink-0 rounded-xl border border-line bg-inset/70 p-3.5 backdrop-blur">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="grid size-8 place-items-center rounded-lg text-[11px] font-semibold text-[#07100c]"
                  style={{ background: active.color }}
                >
                  {initials(active.name)}
                </span>
                <div>
                  <p className="text-[11.5px] font-medium leading-tight text-ink">{active.name}</p>
                  <p className="font-mono text-[8.5px] uppercase tracking-[0.12em] text-ink-3">{active.role}</p>
                </div>
              </div>
              <Badge variant="ghost">Level {level.level}</Badge>
            </div>
            <div className="mt-3 flex items-center justify-between text-[10px]">
              <span className="text-ink-3">{level.label}</span>
              <span className="font-mono text-ink-2">{xp} XP</span>
            </div>
            <Progress value={pct(xp - level.min, level.max - level.min)} className="mt-1.5" />
            <Separator className="my-3" />
            <div className="grid grid-cols-3 gap-1.5 text-center">
              {[
                { label: "Lessons", value: completedLessons.length, total: lessons.length },
                { label: "Scenarios", value: completedScenarios.length, total: scenarios.length },
                { label: "Challenges", value: solvedChallenges.length, total: challenges.length },
              ].map((stat) => (
                <div key={stat.label}>
                  <p className="font-mono text-[13px] text-ink">
                    {stat.value}
                    <span className="text-[9px] text-ink-3">/{stat.total}</span>
                  </p>
                  <p className="text-[8.5px] uppercase tracking-[0.12em] text-ink-3">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </motion.section>

      <section className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat
          label="Commits"
          value={totalCommits}
          hint={`${Object.keys(repo.commits).length} in ${active.name.split(" ")[0]}'s clone`}
          icon={GitCommitHorizontal}
          accent="border-accent/20 bg-accent/10 text-accent"
        />
        <Stat
          label="Branches"
          value={Object.keys(repo.branches).length}
          hint={`HEAD on ${describeHead(repo)}`}
          icon={GitBranch}
          accent="border-violet/20 bg-violet/10 text-violet"
        />
        <Stat
          label="Developers"
          value={sim.developers.length}
          hint="shared remote simulation"
          icon={Users}
          accent="border-blue/20 bg-blue/10 text-blue"
        />
        <Stat
          label="Open PRs"
          value={openPrs.length}
          hint={openPrs[0] ? `#${openPrs[0].number} ${openPrs[0].title}` : "nothing awaiting review"}
          icon={GitPullRequest}
          accent="border-amber/20 bg-amber/10 text-amber"
        />
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <div className="min-w-0 space-y-4">
          <section className="panel min-w-0 overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <div className="flex items-center gap-2">
                <TerminalSquare className="size-3.5 text-accent" />
                <h2 className="text-[12px] font-medium text-ink">Workspace snapshot</h2>
              </div>
              <Button variant="ghost" size="sm" className="h-6 text-[10px] text-ink-3" asChild>
                <Link href="/playground">
                  Open <ArrowUpRight className="size-3" />
                </Link>
              </Button>
            </div>
            <div className="grid min-w-0 gap-0 sm:grid-cols-[1.2fr_1fr]">
              <div className="min-w-0 border-b border-line p-3.5 sm:border-b-0 sm:border-r">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-3">
                    {sim.projectName}
                  </p>
                  <Badge variant={status.clean ? "accent" : "amber"}>
                    {status.clean ? "clean" : `${status.staged.length + status.unstaged.length + status.untracked.length} changes`}
                  </Badge>
                </div>
                <div className="mt-2.5 space-y-1.5">
                  {Object.values(repo.branches)
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .slice(0, 5)
                    .map((branch) => {
                      const current = repo.head.type === "branch" && repo.head.branch === branch.name;
                      return (
                        <div key={branch.name} className="flex items-center gap-2">
                          <GitBranch className={current ? "size-3 text-accent" : "size-3 text-ink-3/60"} />
                          <span className={`truncate font-mono text-[10.5px] ${current ? "text-ink" : "text-ink-2"}`}>
                            {branch.name}
                          </span>
                          {current && <span className="size-1.5 rounded-full bg-accent" />}
                          <span className="ml-auto font-mono text-[9px] text-ink-3">{shortHash(branch.commit)}</span>
                        </div>
                      );
                    })}
                </div>
                <Separator className="my-3" />
                <div className="flex items-center justify-between font-mono text-[9px] text-ink-3">
                  <span>{head ? shortHash(head) : "unborn branch"}</span>
                  <span>
                    {aheadBehind.ahead > 0 && `↑${aheadBehind.ahead} `}
                    {aheadBehind.behind > 0 && `↓${aheadBehind.behind} `}
                    {aheadBehind.ahead === 0 && aheadBehind.behind === 0 && "in sync"}
                  </span>
                </div>
              </div>
              <div className="min-w-0 p-3.5">
                <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-3">Quick commands</p>
                <p className="mt-1 text-[10.5px] leading-relaxed text-ink-3">
                  Run a real command, then inspect the result in the playground.
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[
                    "git status",
                    "git log --oneline --graph --all",
                    "git branch -vv",
                    "git stash list",
                    "git diff --stat",
                  ].map((command) => (
                    <button
                      key={command}
                      type="button"
                      onClick={() => quickCommand(command)}
                      className="rounded-md border border-line bg-inset px-1.5 py-1 font-mono text-[9.5px] text-ink-2 transition-colors hover:border-accent/30 hover:bg-accent/[0.06] hover:text-accent"
                    >
                      {command}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <div className="grid gap-4 sm:grid-cols-2">
            <section className="panel p-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
                  <BookOpen className="size-3" /> Next lesson
                </p>
                <span className="font-mono text-[9px] text-ink-3">{lessonProgress}%</span>
              </div>
              <h3 className="mt-2 text-[15px] font-semibold tracking-[-0.01em] text-ink">{nextLesson.title}</h3>
              <p className="mt-1 text-[11.5px] leading-relaxed text-ink-2">{nextLesson.subtitle}</p>
              <div className="mt-2.5 flex items-center gap-2">
                <Badge variant="ghost">{nextLesson.track}</Badge>
                <Badge variant="ghost">{nextLesson.minutes} min</Badge>
              </div>
              <Progress value={lessonProgress} className="mt-3" />
              <Button variant="secondary" size="sm" className="mt-3 w-full" asChild>
                <Link href={`/learn/${nextLesson.slug}`}>
                  {completedLessons.includes(nextLesson.id) ? "Review lesson" : "Continue"} <ArrowRight className="size-3" />
                </Link>
              </Button>
            </section>

            <section className="panel p-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
                  <Sparkles className="size-3" /> Practice next
                </p>
                <Badge variant="violet">{nextChallenge.difficulty}</Badge>
              </div>
              <h3 className="mt-2 text-[15px] font-semibold tracking-[-0.01em] text-ink">{nextChallenge.title}</h3>
              <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-ink-2">{nextChallenge.description}</p>
              <div className="mt-2.5 flex items-center gap-2">
                <Badge variant="ghost">{nextChallenge.category}</Badge>
                <Badge variant="ghost">{nextChallenge.minutes} min</Badge>
              </div>
              <div className="mt-3 flex gap-2">
                <Button variant="secondary" size="sm" className="flex-1" asChild>
                  <Link href={`/challenges/${nextChallenge.slug}`}>Solve challenge</Link>
                </Button>
                <Button variant="ghost" size="sm" className="flex-1" asChild>
                  <Link href={`/scenarios/${nextScenario.slug}`}>Try scenario</Link>
                </Button>
              </div>
            </section>
          </div>

          <section className="panel">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Users className="size-3.5 text-blue" />
                <h2 className="text-[12px] font-medium text-ink">Team activity</h2>
              </div>
              <Button variant="ghost" size="sm" className="h-6 text-[10px] text-ink-3" asChild>
                <Link href="/collaboration">
                  Team view <ArrowUpRight className="size-3" />
                </Link>
              </Button>
            </div>
            <div className="divide-y divide-line/70">
              {activity.length === 0 && (
                <p className="px-4 py-6 text-center text-[11px] text-ink-3">No activity yet. Make a commit.</p>
              )}
              {activity.map((event) => {
                const style = ACTIVITY_STYLES[event.type] ?? ACTIVITY_STYLES.commit;
                const Icon = style.icon;
                return (
                  <div key={event.id} className="flex items-center gap-2.5 px-4 py-2">
                    <span className={`grid size-6 shrink-0 place-items-center rounded-md border ${style.className}`}>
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
                    {event.commit && <span className="font-mono text-[8.5px] text-ink-3">{shortHash(event.commit)}</span>}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className="panel">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <div className="flex items-center gap-2">
                <GitPullRequest className="size-3.5 text-amber" />
                <h2 className="text-[12px] font-medium text-ink">Pull requests</h2>
              </div>
              <Badge variant="ghost">{openPrs.length} open</Badge>
            </div>
            <div className="space-y-2 p-2.5">
              {openPrs.length === 0 && (
                <p className="px-2 py-4 text-center text-[11px] text-ink-3">No open pull requests.</p>
              )}
              {openPrs.map((pr) => (
                <Link
                  key={pr.id}
                  href="/collaboration"
                  className="block rounded-lg border border-line bg-inset/50 p-2.5 transition-colors hover:border-line-strong hover:bg-surface-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11.5px] font-medium text-ink">
                      <span className="text-ink-3">#{pr.number}</span> {pr.title}
                    </p>
                    <Badge variant={pr.status === "approved" ? "accent" : "ghost"}>{pr.status}</Badge>
                  </div>
                  <p className="mt-1 font-mono text-[9px] text-ink-3">
                    {pr.sourceBranch} → {pr.targetBranch} · {pr.authorName}
                  </p>
                  <p className="mt-0.5 font-mono text-[8.5px] text-ink-3">{formatDateTime(pr.createdAt)}</p>
                </Link>
              ))}
            </div>
          </section>

          <section className="panel p-4">
            <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
              <Trophy className="size-3" /> Progress
            </p>
            <div className="mt-3 space-y-3">
              {[
                {
                  label: "Learning path",
                  value: completedLessons.length,
                  total: lessons.length,
                  href: "/learn",
                  icon: BookOpen,
                },
                {
                  label: "Scenarios",
                  value: completedScenarios.length,
                  total: scenarios.length,
                  href: "/scenarios",
                  icon: Boxes,
                },
                {
                  label: "Challenges",
                  value: solvedChallenges.length,
                  total: challenges.length,
                  href: "/challenges",
                  icon: Sparkles,
                },
                {
                  label: "Interview runs",
                  value: interviewResults.length,
                  total: Math.max(3, interviewResults.length),
                  href: "/interview",
                  icon: GraduationCap,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link key={item.label} href={item.href} className="group block">
                    <div className="flex items-center gap-2">
                      <Icon className="size-3.5 text-ink-3 group-hover:text-accent" />
                      <span className="text-[11px] text-ink-2 group-hover:text-ink">{item.label}</span>
                      <span className="ml-auto font-mono text-[9px] text-ink-3">
                        {item.value}/{item.total}
                      </span>
                    </div>
                    <Progress value={pct(item.value, item.total)} className="mt-1.5 h-1" />
                  </Link>
                );
              })}
            </div>
            <Button size="sm" variant="secondary" className="mt-4 w-full" asChild>
              <Link href="/achievements">
                <Zap className="size-3" /> Achievements
              </Link>
            </Button>
          </section>

          <section className="panel p-4">
            <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
              <Play className="size-3" /> Scenario spotlight
            </p>
            <h3 className="mt-2 text-[13.5px] font-semibold text-ink">{nextScenario.title}</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-2">{nextScenario.description}</p>
            <div className="mt-2 flex items-center gap-1.5">
              <Badge variant="amber">{nextScenario.difficulty}</Badge>
              <Badge variant="ghost">{nextScenario.minutes} min</Badge>
            </div>
            <Button size="sm" variant="secondary" className="mt-3 w-full" asChild>
              <Link href={`/scenarios/${nextScenario.slug}`}>
                Enter scenario <ChevronRight className="size-3" />
              </Link>
            </Button>
          </section>
        </div>
      </div>
    </div>
  );
}
