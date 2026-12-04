"use client";

import {
  Check,
  Flag,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  Rocket,
  type LucideIcon,
} from "lucide-react";
import { cn, pct } from "@/lib/utils";

const PATH =
  "M 8 64 C 15 64, 20 32, 28 32 S 42 66, 50 66 S 64 30, 72 30 S 87 62, 94 62";

const MILESTONES: {
  label: string;
  detail: string;
  icon: LucideIcon;
  x: number;
  y: number;
}[] = [
  { label: "Init", detail: "Start the repo", icon: Flag, x: 8, y: 64 },
  { label: "Commit", detail: "Save a snapshot", icon: GitCommitHorizontal, x: 28, y: 32 },
  { label: "Branch", detail: "Explore safely", icon: GitBranch, x: 50, y: 66 },
  { label: "Merge", detail: "Combine work", icon: GitMerge, x: 72, y: 30 },
  { label: "Ship", detail: "Release it", icon: Rocket, x: 94, y: 62 },
];

export function JourneyMap({ completed, total }: { completed: number; total: number }) {
  const progress = pct(completed, total);
  const allDone = total > 0 && completed >= total;
  const activeIndex = allDone
    ? -1
    : Math.min(MILESTONES.length - 1, Math.floor((progress / 100) * MILESTONES.length));
  const current = MILESTONES[activeIndex];

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-inset/70 p-4 shadow-[0_24px_80px_-40px_rgba(0,0,0,0.9)]">
      <div className="pointer-events-none absolute inset-0 bg-dots opacity-30" />
      <div className="pointer-events-none absolute -right-10 -top-16 size-44 rounded-full bg-accent/10 blur-[60px]" />
      <div className="pointer-events-none absolute -bottom-16 -left-8 size-40 rounded-full bg-violet/10 blur-[60px]" />

      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-3">Campaign map</p>
          <p className="mt-1 text-[13px] font-semibold tracking-[-0.01em] text-ink">
            World 1 · Git fundamentals
          </p>
        </div>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-accent/25 bg-accent/10 font-mono text-[12px] font-semibold text-accent shadow-[0_0_24px_-10px_var(--accent)]">
          {progress}%
        </span>
      </div>

      <div className="relative mt-3 h-[214px]">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          <path
            d={PATH}
            fill="none"
            stroke="var(--line-strong)"
            strokeWidth={1}
            strokeDasharray="2 3"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={PATH}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={1.4}
            strokeDasharray="2 6"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            className="animate-dash-flow"
            opacity={0.5}
          />
          <path
            d={PATH}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={10}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            opacity={0.05}
          />
        </svg>

        {MILESTONES.map((milestone, index) => {
          const done = allDone || index < activeIndex;
          const isCurrent = index === activeIndex;
          const Icon = milestone.icon;
          return (
            <div
              key={milestone.label}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${milestone.x}%`, top: `${milestone.y}%` }}
            >
              <div className="flex flex-col items-center gap-1.5">
                <div className="relative">
                  {isCurrent && (
                    <>
                      <span className="absolute -inset-2 animate-ping rounded-full border border-accent/40" />
                      <span className="absolute -inset-1 rounded-full bg-accent/10 blur-md" />
                    </>
                  )}
                  <span
                    className={cn(
                      "relative grid size-9 place-items-center rounded-full border-2 transition-colors",
                      done
                        ? "border-accent/60 bg-accent/15 text-accent"
                        : isCurrent
                          ? "border-accent bg-accent text-[#04150f] shadow-[0_0_0_5px_rgba(62,224,161,0.1),0_0_28px_-4px_var(--accent)]"
                          : "border-line-strong bg-surface-2 text-ink-3",
                    )}
                  >
                    {done ? <Check className="size-4" /> : <Icon className="size-4" />}
                  </span>
                </div>
                <span
                  className={cn(
                    "whitespace-nowrap rounded-md border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.08em]",
                    isCurrent
                      ? "border-accent/30 bg-accent/10 text-accent"
                      : done
                        ? "border-line bg-surface/80 text-ink-2"
                        : "border-line bg-surface/70 text-ink-3",
                  )}
                >
                  {milestone.label}
                </span>
              </div>
            </div>
          );
        })}

        {current && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2"
            style={{
              left: `clamp(3.5rem, ${current.x}%, calc(100% - 3.5rem))`,
              top: `${Math.max(10, current.y - 28)}%`,
            }}
          >
            <span className="animate-float rounded-full border border-accent/30 bg-accent/15 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.12em] text-accent shadow-[0_8px_24px_-10px_var(--accent)]">
              You are here
            </span>
          </div>
        )}
      </div>

      <div className="relative mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3">
        <p className="text-[10.5px] text-ink-3">
          {allDone
            ? "World cleared — every milestone reached."
            : current
              ? `Next milestone: ${current.label} — ${current.detail.toLowerCase()}.`
              : "Begin your journey."}
        </p>
        <span className="font-mono text-[9px] text-ink-3">
          {completed}/{total} quests
        </span>
      </div>
    </div>
  );
}
