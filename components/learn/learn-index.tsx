"use client";

import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight,
  BookOpen,
  Check,
  Clock3,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  GraduationCap,
  Search,
  Tag,
  Clock,
  Cloud,
  Boxes,
  RotateCcw,
  Layers,
} from "lucide-react";
import { useLearning } from "@/lib/store/learning-store";
import { lessonTracks, lessons, type Lesson } from "@/lib/content/lessons";
import { cn, pct } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

const ICONS: Record<Lesson["icon"], typeof GitCommitHorizontal> = {
  git: GitBranch,
  commit: GitCommitHorizontal,
  branch: GitBranch,
  merge: GitMerge,
  rewind: RotateCcw,
  cloud: Cloud,
  stash: Boxes,
  tag: Tag,
  clock: Clock,
  search: Search,
};

const TRACK_ICONS: Record<string, typeof BookOpen> = {
  foundations: Layers,
  collaboration: GitMerge,
  recovery: RotateCcw,
  expert: GraduationCap,
};

export function LearnIndex() {
  const completedLessons = useLearning((state) => state.completedLessons);
  const next = lessons.find((lesson) => !completedLessons.includes(lesson.id));
  const progress = pct(completedLessons.length, lessons.length);

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow flex items-center gap-1.5">
            <BookOpen className="size-3" /> Curriculum
          </p>
          <h1 className="mt-1.5 text-[26px] font-semibold tracking-[-0.03em] text-ink sm:text-[30px]">
            The Git learning path
          </h1>
          <p className="mt-1.5 max-w-2xl text-[12.5px] leading-relaxed text-ink-2">
            Ten focused lessons, from the three trees to release engineering. Each one ends with a quiz you can
            actually get wrong — and fix.
          </p>
        </div>
        <div className="w-full max-w-[240px] rounded-xl border border-line bg-surface/60 p-3">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="text-ink-3">Path progress</span>
            <span className="font-mono text-ink">{progress}%</span>
          </div>
          <Progress value={progress} className="mt-2" />
          <p className="mt-1.5 font-mono text-[9px] text-ink-3">
            {completedLessons.length} of {lessons.length} lessons complete
          </p>
        </div>
      </header>

      {next && (
        <motion.section
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="mt-5 flex flex-col gap-3 rounded-xl border border-accent/20 bg-accent/[0.05] p-4 sm:flex-row sm:items-center"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-accent/25 bg-accent/10 text-accent">
            <ArrowRight className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-accent/80">
              {completedLessons.length === 0 ? "Start here" : "Continue"}
            </p>
            <p className="mt-0.5 truncate text-[13px] font-medium text-ink">{next.title}</p>
            <p className="truncate text-[11px] text-ink-3">{next.subtitle}</p>
          </div>
          <Button size="sm" asChild>
            <Link href={`/learn/${next.slug}`}>
              Open lesson <ArrowRight className="size-3" />
            </Link>
          </Button>
        </motion.section>
      )}

      <div className="mt-5 space-y-5">
        {lessonTracks.map((track) => {
          const trackLessons = lessons.filter((lesson) => lesson.track === track.id);
          const trackDone = trackLessons.filter((lesson) => completedLessons.includes(lesson.id)).length;
          const TrackIcon = TRACK_ICONS[track.id] ?? BookOpen;
          return (
            <section key={track.id}>
              <div className="mb-2 flex items-center gap-2">
                <TrackIcon className="size-3.5 text-ink-3" />
                <h2 className="text-[13.5px] font-semibold text-ink">{track.label}</h2>
                <span className="font-mono text-[9px] text-ink-3">
                  {trackDone}/{trackLessons.length}
                </span>
                <span className="hidden text-[11px] text-ink-3 sm:inline">— {track.description}</span>
                <span className="ml-auto font-mono text-[9px] text-ink-3">
                  {trackDone === trackLessons.length ? "complete" : ""}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {trackLessons.map((lesson) => {
                  const complete = completedLessons.includes(lesson.id);
                  const Icon = ICONS[lesson.icon];
                  return (
                    <Link
                      key={lesson.id}
                      href={`/learn/${lesson.slug}`}
                      className={cn(
                        "group panel relative flex gap-3 p-3.5 transition-colors hover:border-line-strong hover:bg-surface-2/50",
                        complete && "border-accent/20",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-8 shrink-0 place-items-center rounded-lg border",
                          complete
                            ? "border-accent/25 bg-accent/10 text-accent"
                            : "border-line bg-surface-2 text-ink-3 group-hover:text-ink-2",
                        )}
                      >
                        {complete ? <Check className="size-4" /> : <Icon className="size-4" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[12.5px] font-medium text-ink">{lesson.title}</p>
                          <Badge variant={complete ? "accent" : "ghost"}>{complete ? "done" : lesson.level}</Badge>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-ink-3">
                          {lesson.description}
                        </p>
                        <div className="mt-2 flex items-center gap-2 font-mono text-[9px] text-ink-3">
                          <span className="flex items-center gap-1">
                            <Clock3 className="size-2.5" /> {lesson.minutes} min
                          </span>
                          <span className="flex items-center gap-1">
                            <BookOpen className="size-2.5" /> {lesson.sections.length} sections
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
