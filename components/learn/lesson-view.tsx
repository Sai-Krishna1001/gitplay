"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Clock3,
  Copy,
  Info,
  Lightbulb,
  Play,
  Target,
  TerminalSquare,
  X,
} from "lucide-react";
import { useLearning } from "@/lib/store/learning-store";
import { useSimulation } from "@/lib/store/simulation-store";
import { lessons, nextLesson, type Lesson } from "@/lib/content/lessons";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const CALLOUT_STYLES = {
  accent: { border: "border-accent/25", bg: "bg-accent/[0.05]", text: "text-accent", icon: Lightbulb },
  info: { border: "border-blue/25", bg: "bg-blue/[0.05]", text: "text-blue", icon: Info },
  warning: { border: "border-amber/25", bg: "bg-amber/[0.05]", text: "text-amber", icon: AlertTriangle },
};

export function LessonView({ lesson }: { lesson: Lesson }) {
  const router = useRouter();
  const completed = useLearning((state) => state.completedLessons.includes(lesson.id));
  const selectedAnswer = useLearning((state) => state.lessonAnswers[lesson.id]);
  const answerLessonQuiz = useLearning((state) => state.answerLessonQuiz);
  const completeLesson = useLearning((state) => state.completeLesson);
  const run = useSimulation((state) => state.run);
  const [copied, setCopied] = useState<string | null>(null);

  const next = nextLesson(lesson.slug);
  const answered = selectedAnswer !== undefined;
  const correct = selectedAnswer === lesson.quiz.answer;

  async function copy(command: string) {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(command);
      window.setTimeout(() => setCopied(null), 1400);
    } catch {
      setCopied(null);
    }
  }

  function runInPlayground(command: string) {
    run(command);
    router.push("/playground");
  }

  return (
    <div className="mx-auto max-w-[1080px] px-4 py-5 sm:px-6 sm:py-7">
      <div className="mb-4 flex items-center gap-2 text-[11px] text-ink-3">
        <Link href="/learn" className="flex items-center gap-1 hover:text-ink-2">
          <ArrowLeft className="size-3" /> Learning path
        </Link>
        <ChevronRight className="size-3 text-ink-3/50" />
        <span className="capitalize">{lesson.track}</span>
        <ChevronRight className="size-3 text-ink-3/50" />
        <span className="truncate text-ink-2">{lesson.title}</span>
      </div>

      <header className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={completed ? "accent" : "ghost"}>{completed ? "completed" : lesson.level}</Badge>
            <Badge variant="ghost">{lesson.track}</Badge>
            <span className="flex items-center gap-1 font-mono text-[9px] text-ink-3">
              <Clock3 className="size-2.5" /> {lesson.minutes} min
            </span>
          </div>
          <h1 className="mt-2.5 text-[26px] font-semibold tracking-[-0.03em] text-ink sm:text-[31px]">
            {lesson.title}
          </h1>
          <p className="mt-1 text-[13px] text-ink-2">{lesson.subtitle}</p>
          <p className="mt-2 text-[12px] leading-relaxed text-ink-3">{lesson.description}</p>
        </div>
        <Button
          variant={completed ? "secondary" : "default"}
          className="shrink-0"
          onClick={() => completeLesson(lesson.id)}
          disabled={completed}
        >
          <CheckCircle2 /> {completed ? "Completed" : "Mark complete"}
        </Button>
      </header>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_290px]">
        <div className="min-w-0 space-y-5">
          <section className="panel p-4 sm:p-5">
            <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
              <Target className="size-3" /> Objectives
            </p>
            <ul className="mt-2.5 space-y-1.5">
              {lesson.objectives.map((objective) => (
                <li key={objective} className="flex items-start gap-2 text-[12px] leading-relaxed text-ink-2">
                  <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border border-accent/30 bg-accent/10">
                    <Check className="size-2.5 text-accent" />
                  </span>
                  {objective}
                </li>
              ))}
            </ul>
          </section>

          {lesson.sections.map((section, index) => {
            const calloutStyle = section.callout ? CALLOUT_STYLES[section.callout.tone ?? "accent"] : null;
            const CalloutIcon = calloutStyle?.icon;
            return (
              <section key={section.title} className="panel p-4 sm:p-5">
                <div className="flex items-center gap-2">
                  <span className="grid size-5 place-items-center rounded-md bg-surface-2 font-mono text-[9px] text-ink-3">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{section.title}</h2>
                </div>
                <div className="mt-3 space-y-2.5">
                  {section.body.map((paragraph) => (
                    <p key={paragraph.slice(0, 40)} className="text-[12.5px] leading-[1.75] text-ink-2">
                      {paragraph}
                    </p>
                  ))}
                </div>

                {section.commands && section.commands.length > 0 && (
                  <div className="mt-3.5 overflow-hidden rounded-lg border border-line bg-inset">
                    {section.commands.map((item) => (
                      <div
                        key={item.command}
                        className="group flex items-center gap-2 border-b border-line/60 px-2.5 py-1.5 last:border-b-0"
                      >
                        <span className="text-accent/60">$</span>
                        <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-2">
                          {item.command}
                        </code>
                        <span className="hidden max-w-[180px] truncate text-[9.5px] text-ink-3 lg:block">
                          {item.description}
                        </span>
                        <button
                          type="button"
                          onClick={() => copy(item.command)}
                          className="rounded p-1 text-ink-3 opacity-0 transition-opacity hover:bg-elevated hover:text-ink group-hover:opacity-100"
                          aria-label={`Copy ${item.command}`}
                        >
                          {copied === item.command ? <Check className="size-3 text-accent" /> : <Copy className="size-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => runInPlayground(item.command)}
                          className="rounded p-1 text-ink-3 opacity-0 transition-opacity hover:bg-elevated hover:text-accent group-hover:opacity-100"
                          aria-label={`Run ${item.command} in playground`}
                          title="Run in playground"
                        >
                          <Play className="size-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {section.callout && calloutStyle && CalloutIcon && (
                  <div className={cn("mt-3.5 rounded-lg border p-3", calloutStyle.border, calloutStyle.bg)}>
                    <p className={cn("flex items-center gap-1.5 text-[11px] font-medium", calloutStyle.text)}>
                      <CalloutIcon className="size-3.5" /> {section.callout.title}
                    </p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-ink-2">{section.callout.body}</p>
                  </div>
                )}
              </section>
            );
          })}

          <section className="panel p-4 sm:p-5">
            <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
              <CircleHelp className="size-3" /> Check your understanding
            </p>
            <h2 className="mt-2 text-[14px] font-semibold text-ink">{lesson.quiz.question}</h2>
            <div className="mt-3 space-y-1.5">
              {lesson.quiz.options.map((option, index) => {
                const chosen = selectedAnswer === index;
                const isAnswer = lesson.quiz.answer === index;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => answerLessonQuiz(lesson.id, index)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-[12px] transition-colors",
                      !answered && "border-line bg-inset/50 text-ink-2 hover:border-line-strong hover:text-ink",
                      answered && isAnswer && "border-accent/40 bg-accent/[0.07] text-ink",
                      answered && chosen && !isAnswer && "border-red/40 bg-red/[0.06] text-ink",
                      answered && !chosen && !isAnswer && "border-line bg-inset/40 text-ink-3",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded-full border font-mono text-[9px]",
                        answered && isAnswer
                          ? "border-accent/40 bg-accent/15 text-accent"
                          : answered && chosen
                            ? "border-red/40 bg-red/15 text-red"
                            : "border-line text-ink-3",
                      )}
                    >
                      {answered && isAnswer ? (
                        <Check className="size-3" />
                      ) : answered && chosen && !isAnswer ? (
                        <X className="size-3" />
                      ) : (
                        String.fromCharCode(65 + index)
                      )}
                    </span>
                    {option}
                  </button>
                );
              })}
            </div>
            {answered && (
              <div
                className={cn(
                  "mt-3 rounded-lg border p-3",
                  correct ? "border-accent/25 bg-accent/[0.05]" : "border-amber/25 bg-amber/[0.05]",
                )}
              >
                <p className={cn("flex items-center gap-1.5 text-[11px] font-medium", correct ? "text-accent" : "text-amber")}>
                  {correct ? <CheckCircle2 className="size-3.5" /> : <Lightbulb className="size-3.5" />}
                  {correct ? "Correct" : "Not quite — here is why"}
                </p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-ink-2">{lesson.quiz.explanation}</p>
                {correct && (
                  <Button size="sm" variant="secondary" className="mt-2.5" onClick={() => completeLesson(lesson.id)}>
                    <CheckCircle2 className="size-3" /> Complete lesson
                  </Button>
                )}
              </div>
            )}
          </section>

          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/learn">
                <ArrowLeft className="size-3" /> All lessons
              </Link>
            </Button>
            {next ? (
              <Button size="sm" asChild>
                <Link href={`/learn/${next.slug}`}>
                  Next: {next.title} <ArrowRight className="size-3" />
                </Link>
              </Button>
            ) : (
              <Button size="sm" asChild>
                <Link href="/achievements">
                  See achievements <ArrowRight className="size-3" />
                </Link>
              </Button>
            )}
          </div>
        </div>

        <aside className="space-y-3">
          <section className="panel sticky top-[70px] p-4">
            <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">
              <TerminalSquare className="size-3" /> Practice in the shell
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink-3">
              Run these against the seeded TaskFlow repository. Nothing is permanent — undo is one keystroke away.
            </p>
            <div className="mt-3 space-y-1.5">
              {lesson.practice.map((command) => (
                <div key={command} className="rounded-md border border-line bg-inset px-2 py-1.5">
                  <code className="block break-all font-mono text-[10px] text-ink-2">{command}</code>
                  <div className="mt-1 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => runInPlayground(command)}
                      className="flex items-center gap-1 rounded px-1 py-0.5 font-mono text-[9px] text-accent hover:bg-accent/10"
                    >
                      <Play className="size-2.5" /> run
                    </button>
                    <button
                      type="button"
                      onClick={() => copy(command)}
                      className="flex items-center gap-1 rounded px-1 py-0.5 font-mono text-[9px] text-ink-3 hover:bg-elevated hover:text-ink"
                    >
                      <Copy className="size-2.5" /> copy
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <Separator className="my-3" />
            <Tabs defaultValue="notes">
              <TabsList className="w-full">
                <TabsTrigger value="notes" className="flex-1">
                  Notes
                </TabsTrigger>
                <TabsTrigger value="takeaways" className="flex-1">
                  Takeaways
                </TabsTrigger>
              </TabsList>
              <TabsContent value="notes" className="pt-2">
                <p className="text-[10.5px] leading-relaxed text-ink-3">
                  The engine records every ref movement in the reflog. If a command surprises you, inspect the
                  internals tab instead of resetting blindly.
                </p>
              </TabsContent>
              <TabsContent value="takeaways" className="pt-2">
                <ul className="space-y-1">
                  {lesson.objectives.map((objective) => (
                    <li key={objective} className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-ink-3">
                      <Check className="mt-0.5 size-2.5 shrink-0 text-accent" /> {objective}
                    </li>
                  ))}
                </ul>
              </TabsContent>
            </Tabs>
            <Button variant="ghost" size="sm" className="mt-3 w-full justify-start text-[10px] text-ink-3" asChild>
              <Link href="/reference">
                <BookOpen className="size-3" /> Open command reference
              </Link>
            </Button>
          </section>

          <section className="panel p-4">
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">Up next</p>
            <div className="mt-2 space-y-1.5">
              {lessons
                .filter((item) => item.track === lesson.track && item.id !== lesson.id)
                .slice(0, 3)
                .map((item) => (
                  <Link
                    key={item.id}
                    href={`/learn/${item.slug}`}
                    className="flex items-center gap-2 rounded-md px-1.5 py-1 text-[11px] text-ink-3 hover:bg-surface-2 hover:text-ink-2"
                  >
                    <BookOpen className="size-3" />
                    <span className="truncate">{item.title}</span>
                  </Link>
                ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
