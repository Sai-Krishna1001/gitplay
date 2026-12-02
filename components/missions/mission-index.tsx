"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight,
  Boxes,
  Check,
  CheckCircle2,
  Clock3,
  Filter,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { useLearning } from "@/lib/store/learning-store";
import { scenarios } from "@/lib/content/scenarios";
import { challenges } from "@/lib/content/challenges";
import type { Mission } from "@/lib/content/missions";
import { cn, pct } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

const DIFFICULTY_STYLES: Record<Mission["difficulty"], string> = {
  Starter: "border-accent/25 bg-accent/10 text-accent",
  Intermediate: "border-blue/25 bg-blue/10 text-blue",
  Advanced: "border-violet/25 bg-violet/10 text-violet",
  Expert: "border-amber/25 bg-amber/10 text-amber",
};

export function MissionIndex({ kind }: { kind: "scenario" | "challenge" }) {
  const missions = kind === "scenario" ? scenarios : challenges;
  const completedScenarios = useLearning((state) => state.completedScenarios);
  const solvedChallenges = useLearning((state) => state.solvedChallenges);
  const completedIds = kind === "scenario" ? completedScenarios : solvedChallenges;
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(missions.map((mission) => mission.category)))],
    [missions],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return missions.filter((mission) => {
      const matchesCategory = category === "All" || mission.category === category;
      const haystack = `${mission.title} ${mission.subtitle} ${mission.description} ${mission.category} ${mission.difficulty}`.toLowerCase();
      return matchesCategory && (!needle || haystack.includes(needle));
    });
  }, [category, missions, query]);

  const done = missions.filter((mission) => completedIds.includes(mission.id)).length;
  const progress = pct(done, missions.length);
  const isScenario = kind === "scenario";
  const Icon = isScenario ? Boxes : Sparkles;
  const basePath = isScenario ? "/scenarios" : "/challenges";

  return (
    <div className="mx-auto max-w-[1180px] px-4 py-6 sm:px-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow flex items-center gap-1.5">
            <Icon className="size-3" /> {isScenario ? "Incident arena" : "Skill arena"}
          </p>
          <h1 className="mt-1.5 text-[26px] font-semibold tracking-[-0.03em] text-ink sm:text-[31px]">
            {isScenario ? "Real-world scenarios" : "Challenge arena"}
          </h1>
          <p className="mt-1.5 max-w-2xl text-[12.5px] leading-relaxed text-ink-2">
            {isScenario
              ? "Step into a working repository and resolve the kinds of incidents that actually page a team. Every scenario is validated against Git state, not a script."
              : "Sharpen your Git instincts with focused missions. The engine checks branches, commits, files, tags, and remotes after every attempt."}
          </p>
        </div>
        <div className="w-full max-w-[235px] rounded-xl border border-line bg-surface/60 p-3">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="text-ink-3">{isScenario ? "Scenarios resolved" : "Challenges solved"}</span>
            <span className="font-mono text-ink">{progress}%</span>
          </div>
          <Progress value={progress} className="mt-2" />
          <p className="mt-1.5 font-mono text-[9px] text-ink-3">
            {done} of {missions.length} complete
          </p>
        </div>
      </header>

      {done < missions.length && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="mt-5 flex items-start gap-3 rounded-xl border border-accent/20 bg-accent/[0.05] p-3.5"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-accent/25 bg-accent/10 text-accent">
            <Target className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-ink">
              {isScenario ? "Each scenario runs in its own isolated repository." : "Check your work whenever you are ready."}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-ink-3">
              {isScenario
                ? "Your playground stays untouched. Hints are available, and you can reset or replay at any time."
                : "Use the real terminal and editor. Run checks to see exactly which state conditions still need work."}
            </p>
          </div>
        </motion.div>
      )}

      <div className="mt-5 flex flex-col gap-2.5 border-b border-line pb-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-3" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={isScenario ? "Search scenarios, categories, or difficulty" : "Search challenges, categories, or difficulty"}
            className="h-8 pl-8 text-[12px]"
            aria-label="Search missions"
          />
        </div>
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          <Filter className="mr-0.5 size-3 shrink-0 text-ink-3" />
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              aria-pressed={category === item}
              className={cn(
                "whitespace-nowrap rounded-md border px-2 py-1 font-mono text-[9.5px] transition-colors",
                category === item
                  ? "border-accent/30 bg-accent/10 text-accent"
                  : "border-line bg-inset text-ink-3 hover:border-line-strong hover:text-ink-2",
              )}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="panel mt-4 flex flex-col items-center justify-center gap-2 px-5 py-14 text-center">
          <Search className="size-5 text-ink-3/60" />
          <p className="text-[13px] font-medium text-ink-2">No matching {isScenario ? "scenarios" : "challenges"}</p>
          <p className="max-w-sm text-[11.5px] leading-relaxed text-ink-3">
            Try a different search term or reset the category filter.
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setQuery("");
              setCategory("All");
            }}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="mt-4 grid gap-2.5 md:grid-cols-2">
          {filtered.map((mission) => {
            const complete = completedIds.includes(mission.id);
            return (
              <Link
                key={mission.id}
                href={`${basePath}/${mission.slug}`}
                className={cn(
                  "group panel flex flex-col p-4 transition-colors hover:border-line-strong hover:bg-surface-2/40",
                  complete && "border-accent/20 bg-accent/[0.025]",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "rounded-md border px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.1em]",
                        DIFFICULTY_STYLES[mission.difficulty],
                      )}
                    >
                      {mission.difficulty}
                    </span>
                    <span className="font-mono text-[8.5px] uppercase tracking-[0.12em] text-ink-3">
                      {mission.category}
                    </span>
                  </div>
                  <span
                    className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-md border",
                      complete
                        ? "border-accent/30 bg-accent/10 text-accent"
                        : "border-line bg-surface-2 text-ink-3 group-hover:text-ink-2",
                    )}
                  >
                    {complete ? <Check className="size-3" /> : <ArrowRight className="size-3" />}
                  </span>
                </div>
                <h2 className="mt-2.5 text-[14px] font-semibold tracking-[-0.01em] text-ink">{mission.title}</h2>
                <p className="mt-0.5 text-[11.5px] text-ink-2">{mission.subtitle}</p>
                <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-ink-3">{mission.description}</p>
                <div className="mt-auto flex flex-wrap items-center gap-3 pt-3 font-mono text-[9px] text-ink-3">
                  <span className="flex items-center gap-1">
                    <Clock3 className="size-2.5" /> {mission.minutes} min
                  </span>
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="size-2.5" /> {mission.checks.length} checks
                  </span>
                  <span className="flex items-center gap-1">
                    {complete ? <CheckCircle2 className="size-2.5 text-accent" /> : <Boxes className="size-2.5" />}
                    {complete ? "completed" : "ready"}
                  </span>
                  <span className="ml-auto flex items-center gap-1 text-ink-3 transition-colors group-hover:text-accent">
                    {complete ? "Revisit" : "Open"} <ArrowRight className="size-2.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface/40 px-3.5 py-2.5">
        <p className="text-[11px] text-ink-3">
          Want free-form practice first? The playground gives you the full repository and no mission checks.
        </p>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/playground">
            Open playground <ArrowRight className="size-3" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
