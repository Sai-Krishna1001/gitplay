"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight,
  Gamepad2,
  Keyboard,
  Sparkles,
  Target,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const STEPS: { icon: LucideIcon; title: string; body: string; tone: string }[] = [
  {
    icon: Target,
    title: "Pick a quest",
    body: "Choose a lesson, challenge, or incident from the campaign map. Every quest is a tiny, winnable goal.",
    tone: "border-accent/25 bg-accent/10 text-accent",
  },
  {
    icon: Keyboard,
    title: "Take your turn",
    body: "Tap a suggested command or type it yourself. A real Git repository reacts — commits, branches, merges, all of it.",
    tone: "border-blue/25 bg-blue/10 text-blue",
  },
  {
    icon: Trophy,
    title: "Level up",
    body: "Clear quests to earn XP, unlock badges, and push your character up the ranks. Nothing you do here can break anything.",
    tone: "border-amber/25 bg-amber/10 text-amber",
  },
];

export function HowToPlay({ nextHref }: { nextHref: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="outline" size="lg" onClick={() => setOpen(true)}>
        <Gamepad2 /> How to play
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-lg overflow-y-auto p-0">
          <div className="relative overflow-hidden border-b border-line bg-surface-2/60 p-5 pr-12">
            <div className="pointer-events-none absolute inset-0 bg-dots opacity-25" />
            <div className="pointer-events-none absolute -right-10 -top-14 size-40 rounded-full bg-accent/15 blur-[50px]" />
            <div className="pointer-events-none absolute -bottom-16 left-10 size-36 rounded-full bg-violet/15 blur-[50px]" />
            <div className="relative">
              <Badge variant="accent">
                <Sparkles /> Quick start
              </Badge>
              <h2 className="mt-3 text-[21px] font-semibold leading-tight tracking-[-0.03em] text-ink">
                Three steps to your first commit
              </h2>
              <p className="mt-1.5 text-[12px] leading-relaxed text-ink-2">
                No previous Git experience needed. You play with a real repository, and every move can be undone.
              </p>
            </div>
          </div>

          <div className="space-y-2 p-4">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <motion.div
                  key={step.title}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.08 + index * 0.07, duration: 0.3 }}
                  className="flex items-start gap-3 rounded-xl border border-line bg-surface-2/40 p-3"
                >
                  <span className={`grid size-8 shrink-0 place-items-center rounded-lg border ${step.tone}`}>
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-[12.5px] font-medium text-ink">
                      <span className="font-mono text-[9px] text-ink-3">0{index + 1}</span>
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-ink-3">{step.body}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>

          <DialogHeader className="sr-only">
            <DialogTitle>How to play</DialogTitle>
            <DialogDescription>Three steps to begin your Git adventure.</DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Look around first
            </Button>
            <Button asChild onClick={() => setOpen(false)}>
              <Link href={nextHref}>
                Start quest <ArrowRight />
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
