"use client";

import Link from "next/link";
import { motion } from "motion/react";
import {
  Check,
  Clock,
  Cloud,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  GraduationCap,
  Layers,
  Play,
  RotateCcw,
  Tag,
  type LucideIcon,
} from "lucide-react";
import { lessonTracks, lessons, type Lesson, type LessonTrack } from "@/lib/content/lessons";
import { useLearning } from "@/lib/store/learning-store";
import { cn, pct } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const LESSON_ICONS: Record<Lesson["icon"], LucideIcon> = {
  git: GitBranch,
  commit: GitCommitHorizontal,
  branch: GitBranch,
  merge: GitMerge,
  rewind: RotateCcw,
  cloud: Cloud,
  stash: Layers,
  tag: Tag,
  clock: Clock,
  search: Cloud,
};

const TRACK_META: Record<
  LessonTrack,
  { icon: LucideIcon; bg: string; border: string; text: string; bar: string }
> = {
  foundations: {
    icon: Layers,
    bg: "bg-accent/10",
    border: "border-accent/25",
    text: "text-accent",
    bar: "from-accent/80 to-accent/20",
  },
  collaboration: {
    icon: GitMerge,
    bg: "bg-blue/10",
    border: "border-blue/25",
    text: "text-blue",
    bar: "from-blue/80 to-blue/20",
  },
  recovery: {
    icon: RotateCcw,
    bg: "bg-amber/10",
    border: "border-amber/25",
    text: "text-amber",
    bar: "from-amber/80 to-amber/20",
  },
  expert: {
    icon: GraduationCap,
    bg: "bg-violet/10",
    border: "border-violet/25",
    text: "text-violet",
    bar: "from-violet/80 to-violet/20",
  },
};

export function QuestMap() {
  const completed = useLearning((state) => state.completedLessons);
  const next = lessons.find((lesson) => !completed.includes(lesson.id));

  return (
    <section className="panel overflow-hidden">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <span className="grid size-7 place-items-center rounded-lg border border-accent/25 bg-accent/10 text-accent">
          <Layers className="size-3.5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[12.5px] font-semibold text-ink">Campaign chapters</h2>
          <p className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-ink-3">
            Clear lessons to unlock the next realm
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="font-mono text-[9.5px] text-ink-3">{completed.length}/{lessons.length}</span>
          <Button variant="ghost" size="sm" className="h-7 text-[10px] text-ink-3" asChild>
            <Link href="/learn">
              Full path <Play className="size-2.5" />
            </Link>
          </Button>
        </div>
      </header>

      <div className="divide-y divide-line/70">
        {lessonTracks.map((track, index) => {
          const trackLessons = lessons.filter((lesson) => lesson.track === track.id);
          const done = trackLessons.filter((lesson) => completed.includes(lesson.id)).length;
          const trackProgress = pct(done, trackLessons.length);
          const meta = TRACK_META[track.id];
          const TrackIcon = meta.icon;
          const cleared = done === trackLessons.length;

          return (
            <motion.div
              key={track.id}
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-30px" }}
              transition={{ duration: 0.35, delay: index * 0.05 }}
              className="px-4 py-3.5"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-lg border",
                    meta.bg,
                    meta.border,
                    meta.text,
                  )}
                >
                  <TrackIcon className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-3">
                    Chapter {String(index + 1).padStart(2, "0")}
                  </p>
                  <h3 className="text-[12.5px] font-semibold text-ink">{track.label}</h3>
                </div>
                <span
                  className={cn(
                    "ml-auto rounded-full border px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em]",
                    cleared
                      ? "border-accent/30 bg-accent/10 text-accent"
                      : "border-line bg-surface-2 text-ink-3",
                  )}
                >
                  {cleared ? "Cleared" : `${done}/${trackLessons.length}`}
                </span>
              </div>

              <div className="relative mt-3.5">
                <div className="absolute left-6 right-6 top-4 h-px bg-line" />
                <div
                  className={cn(
                    "absolute left-6 top-4 h-px bg-gradient-to-r transition-all duration-700",
                    meta.bar,
                  )}
                  style={{ width: `calc((100% - 3rem) * ${trackProgress / 100})` }}
                />

                <div className="relative flex items-start justify-between gap-1">
                  {trackLessons.map((lesson) => {
                    const complete = completed.includes(lesson.id);
                    const isNext = lesson.id === next?.id;
                    const Icon = complete ? Check : LESSON_ICONS[lesson.icon];
                    return (
                      <Link
                        key={lesson.id}
                        href={`/learn/${lesson.slug}`}
                        title={`${lesson.title} · ${lesson.minutes} min`}
                        className="group flex w-14 flex-col items-center gap-1.5 text-center sm:w-20"
                      >
                        <span className="relative">
                          {isNext && (
                            <span className="absolute -inset-1.5 animate-ping rounded-full border border-accent/40" />
                          )}
                          <span
                            className={cn(
                              "relative grid size-8 place-items-center rounded-full border-2 bg-base transition-all duration-200 group-hover:-translate-y-0.5 sm:size-9",
                              complete
                                ? "border-accent/55 bg-accent/15 text-accent"
                                : isNext
                                  ? "border-accent bg-accent text-[#04150f] shadow-[0_0_0_4px_rgba(62,224,161,0.1),0_0_22px_-6px_var(--accent)]"
                                  : "border-line-strong bg-surface-2 text-ink-3 group-hover:border-line-strong group-hover:text-ink-2",
                            )}
                          >
                            <Icon className="size-3.5" />
                          </span>
                        </span>
                        <span
                          className={cn(
                            "line-clamp-2 min-h-[1.9rem] text-[9px] leading-tight transition-colors sm:text-[9.5px]",
                            complete
                              ? "text-ink-2"
                              : isNext
                                ? "text-ink"
                                : "text-ink-3 group-hover:text-ink-2",
                          )}
                        >
                          {lesson.title}
                        </span>
                        <span
                          className={cn(
                            "font-mono text-[7.5px] uppercase tracking-[0.1em]",
                            isNext ? "text-accent" : "text-ink-3/70",
                          )}
                        >
                          {complete ? "done" : isNext ? "play" : `${lesson.minutes}m`}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
