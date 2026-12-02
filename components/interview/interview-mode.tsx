"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  GraduationCap,
  History,
  ListChecks,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  X,
  XCircle,
} from "lucide-react";
import {
  interviewQuestions,
  pickInterviewQuestions,
  type InterviewQuestion,
} from "@/lib/content/interview";
import { useLearning } from "@/lib/store/learning-store";
import { cn, formatDateTime, pct } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";

const PASS_THRESHOLD = 80;
const OPTION_LABELS = ["A", "B", "C", "D", "E", "F"];
const QUESTION_COUNTS = [5, 8] as const;

type QuestionCount = (typeof QUESTION_COUNTS)[number];
type Phase = "start" | "session" | "results";

function difficultyVariant(difficulty: InterviewQuestion["difficulty"]): "ghost" | "blue" | "violet" {
  if (difficulty === "Senior") return "violet";
  if (difficulty === "Mid") return "blue";
  return "ghost";
}

export function InterviewMode() {
  const recordInterview = useLearning((state) => state.recordInterview);
  const interviewResults = useLearning((state) => state.interviewResults);

  const [phase, setPhase] = useState<Phase>("start");
  const [questionCount, setQuestionCount] = useState<QuestionCount>(8);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const recordedRef = useRef(false);

  const total = questions.length;
  const currentQuestion = questions[currentIndex];
  const selected = answers[currentIndex] ?? null;
  const answeredCount = answers.filter((answer) => answer !== null).length;
  const liveCorrect = questions.reduce(
    (score, question, index) => score + (answers[index] === question.answer ? 1 : 0),
    0,
  );
  const percentage = pct(liveCorrect, total);
  const passed = total > 0 && percentage >= PASS_THRESHOLD;
  const sessionProgress = pct(answeredCount, total);
  const recentAttempts = interviewResults.slice(-6).reverse();
  const bestPercentage = interviewResults.reduce(
    (best, result) => Math.max(best, pct(result.score, result.total)),
    0,
  );

  function startSession(count: QuestionCount = questionCount) {
    const picked = pickInterviewQuestions(count, Date.now());
    recordedRef.current = false;
    setQuestions(picked);
    setAnswers(Array.from({ length: picked.length }, () => null));
    setCurrentIndex(0);
    setPhase(picked.length > 0 ? "session" : "start");
  }

  function selectAnswer(optionIndex: number) {
    if (selected !== null) return;
    setAnswers((previous) => {
      const next = [...previous];
      next[currentIndex] = optionIndex;
      return next;
    });
  }

  function goToNext() {
    if (selected === null || total === 0) return;
    if (currentIndex < total - 1) {
      setCurrentIndex((index) => index + 1);
      return;
    }
    if (recordedRef.current) {
      setPhase("results");
      return;
    }
    const finalScore = questions.reduce(
      (score, question, index) => score + (answers[index] === question.answer ? 1 : 0),
      0,
    );
    recordedRef.current = true;
    recordInterview(finalScore, total);
    setPhase("results");
  }

  function backToStart() {
    setPhase("start");
    setQuestions([]);
    setAnswers([]);
    setCurrentIndex(0);
    recordedRef.current = false;
  }

  if (phase === "session" && currentQuestion) {
    const answered = selected !== null;
    const correct = selected === currentQuestion.answer;

    return (
      <div className="mx-auto max-w-[940px] px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow flex items-center gap-1.5">
              <GraduationCap className="size-3" /> Interview session
            </p>
            <h1 className="mt-1.5 text-[24px] font-semibold tracking-[-0.03em] text-ink sm:text-[28px]">
              Question {currentIndex + 1} of {total}
            </h1>
            <p className="mt-1 text-[12px] text-ink-3">
              Commit to an answer, read the explanation, then move on.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={backToStart}>
            <X className="size-3.5" /> Exit session
          </Button>
        </div>

        <div className="panel mt-4 p-4">
          <div className="flex items-center justify-between gap-2 font-mono text-[9.5px]">
            <span className="text-ink-3">Session progress</span>
            <span className="tabular-nums text-ink-2">
              {answeredCount}/{total} answered · {liveCorrect} correct
            </span>
          </div>
          <Progress
            value={sessionProgress}
            className="mt-2"
            aria-label={`Interview progress: ${answeredCount} of ${total} answered`}
          />
          <div className="mt-2 flex gap-1" aria-hidden="true">
            {questions.map((question, index) => {
              const answer = answers[index];
              const isCurrent = index === currentIndex;
              const isCorrect = answer === question.answer;
              return (
                <span
                  key={question.id}
                  className={cn(
                    "h-1 flex-1 rounded-full transition-colors",
                    isCurrent
                      ? "bg-ink"
                      : answer !== null
                        ? isCorrect
                          ? "bg-accent"
                          : "bg-amber"
                        : "bg-elevated",
                  )}
                />
              );
            })}
          </div>
        </div>

        <section className="panel mt-4 overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
            <Badge variant="accent">{currentQuestion.topic}</Badge>
            <Badge variant={difficultyVariant(currentQuestion.difficulty)}>
              {currentQuestion.difficulty}
            </Badge>
            <span className="ml-auto font-mono text-[9.5px] tabular-nums text-ink-3">
              {String(currentIndex + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            </span>
          </div>

          <div className="p-4 sm:p-6">
            <p className="eyebrow flex items-center gap-1.5">
              <Target className="size-3" /> Scenario question
            </p>
            <h2 className="mt-2 text-balance text-[18px] font-semibold leading-relaxed tracking-[-0.01em] text-ink sm:text-[20px]">
              {currentQuestion.question}
            </h2>

            <fieldset className="mt-4 space-y-2" disabled={answered}>
              <legend className="sr-only">Choose one answer</legend>
              {currentQuestion.options.map((option, optionIndex) => {
                const chosen = selected === optionIndex;
                const isAnswer = currentQuestion.answer === optionIndex;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => selectAnswer(optionIndex)}
                    aria-pressed={chosen}
                    className={cn(
                      "group flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left text-[12.5px] leading-relaxed transition-colors disabled:cursor-default",
                      !answered &&
                        "border-line bg-inset/40 text-ink-2 hover:border-line-strong hover:bg-surface-2/60 hover:text-ink",
                      answered && isAnswer && "border-accent/40 bg-accent/[0.07] text-ink",
                      answered && chosen && !isAnswer && "border-red/40 bg-red/[0.07] text-ink",
                      answered && !chosen && !isAnswer && "border-line/60 bg-inset/20 text-ink-3",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border font-mono text-[10px]",
                        answered && isAnswer
                          ? "border-accent/40 bg-accent/15 text-accent"
                          : answered && chosen
                            ? "border-red/40 bg-red/15 text-red"
                            : "border-line text-ink-3 group-hover:text-ink-2",
                      )}
                      aria-hidden="true"
                    >
                      {answered && isAnswer ? (
                        <Check className="size-3" />
                      ) : answered && chosen ? (
                        <X className="size-3" />
                      ) : (
                        OPTION_LABELS[optionIndex]
                      )}
                    </span>
                    <span className="min-w-0 flex-1">{option}</span>
                  </button>
                );
              })}
            </fieldset>

            {answered && (
              <div
                role="status"
                aria-live="polite"
                className={cn(
                  "mt-4 rounded-xl border p-3.5",
                  correct
                    ? "border-accent/25 bg-accent/[0.05]"
                    : "border-amber/25 bg-amber/[0.05]",
                )}
              >
                <p
                  className={cn(
                    "flex items-center gap-1.5 text-[11.5px] font-medium",
                    correct ? "text-accent" : "text-amber",
                  )}
                >
                  {correct ? (
                    <CheckCircle2 className="size-3.5" />
                  ) : (
                    <XCircle className="size-3.5" />
                  )}
                  {correct ? "Correct" : "Not quite"}
                </p>
                {!correct && (
                  <p className="mt-1 text-[11.5px] text-ink-2">
                    Correct answer:{" "}
                    <span className="text-ink">{currentQuestion.options[currentQuestion.answer]}</span>
                  </p>
                )}
                <p className="mt-1 text-[11.5px] leading-relaxed text-ink-2">
                  {currentQuestion.explanation}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3">
            <p className="font-mono text-[9.5px] text-ink-3">
              {answered
                ? "Answer locked for this session."
                : "Select an answer to unlock the next question."}
            </p>
            <Button className="ml-auto" onClick={goToNext} disabled={selected === null}>
              {currentIndex === total - 1 ? "Finish & review" : "Next question"}
              <ArrowRight />
            </Button>
          </div>
        </section>
      </div>
    );
  }

  if (phase === "results") {
    const message =
      percentage === 100
        ? "A perfect run. Every explanation matched your reasoning."
        : passed
          ? `You cleared the ${PASS_THRESHOLD}% pass mark. Review the explanations to hold the level.`
          : `You are ${PASS_THRESHOLD - percentage} percentage point${PASS_THRESHOLD - percentage === 1 ? "" : "s"} below the ${PASS_THRESHOLD}% pass mark. Use the review below, then run it again.`;

    return (
      <div className="mx-auto max-w-[980px] px-4 py-6 sm:px-6">
        <div>
          <p className="eyebrow flex items-center gap-1.5">
            <Sparkles className="size-3" /> Session complete
          </p>
          <h1 className="mt-1.5 text-[25px] font-semibold tracking-[-0.03em] text-ink sm:text-[30px]">
            Interview results
          </h1>
          <p className="mt-1 text-[12px] text-ink-3">
            Saved to your learning store. Only this completed attempt was recorded.
          </p>
        </div>

        <section className="panel mt-4 overflow-hidden">
          <div className="relative grid gap-5 p-5 sm:p-6 md:grid-cols-[auto_1fr] md:items-center">
            <div
              className="relative mx-auto grid size-36 shrink-0 place-items-center rounded-full"
              style={{
                background: `conic-gradient(${passed ? "var(--accent)" : "var(--amber)"} ${
                  percentage * 3.6
                }deg, var(--line) 0deg)`,
              }}
              aria-hidden="true"
            >
              <div className="grid size-[116px] place-items-center rounded-full border border-line bg-surface text-center">
                <div>
                  <p className="font-mono text-[30px] font-semibold leading-none tracking-[-0.04em] text-ink">
                    {percentage}%
                  </p>
                  <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-3">
                    {liveCorrect}/{total} correct
                  </p>
                </div>
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={passed ? "accent" : "amber"}>
                  {passed ? <CheckCircle2 /> : <Target />}
                  {passed ? "Interview ready" : "Needs practice"}
                </Badge>
                <Badge variant="ghost">{questionCount}-question session</Badge>
              </div>
              <h2 className="mt-3 text-[19px] font-semibold tracking-[-0.02em] text-ink">
                {percentage === 100 ? "Perfect session." : passed ? "Strong pass." : "Close the gaps."}
              </h2>
              <p className="mt-1.5 max-w-xl text-[12px] leading-relaxed text-ink-2">{message}</p>

              <div className="mt-3.5 grid grid-cols-3 gap-2">
                {[
                  { label: "Score", value: `${liveCorrect}/${total}` },
                  { label: "Accuracy", value: `${percentage}%` },
                  { label: "Pass mark", value: `${PASS_THRESHOLD}%` },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-line bg-inset/50 px-2 py-1.5 text-center"
                  >
                    <p className="font-mono text-[14px] tabular-nums text-ink">{stat.value}</p>
                    <p className="text-[8px] uppercase tracking-[0.12em] text-ink-3">
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={() => startSession()}>
                  <RotateCcw /> New {questionCount}-question session
                </Button>
                <Button variant="secondary" onClick={backToStart}>
                  <ListChecks /> Back to overview
                </Button>
                <Button variant="ghost" asChild>
                  <Link href="/achievements">
                    Achievements <ArrowRight className="size-3" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section className="panel mt-4 overflow-hidden" aria-labelledby="review-heading">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
            <div className="flex items-center gap-2">
              <ListChecks className="size-3.5 text-accent" />
              <h2 id="review-heading" className="text-[12px] font-medium text-ink">
                Per-question review
              </h2>
            </div>
            <Badge variant="ghost">
              {liveCorrect} correct · {total - liveCorrect} missed
            </Badge>
          </div>

          <ol className="divide-y divide-line/70">
            {questions.map((question, index) => {
              const chosen = answers[index];
              const isCorrect = chosen === question.answer;
              return (
                <li key={question.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <span
                      className={cn(
                        "mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg border",
                        isCorrect
                          ? "border-accent/30 bg-accent/10 text-accent"
                          : "border-amber/30 bg-amber/10 text-amber",
                      )}
                      aria-hidden="true"
                    >
                      {isCorrect ? <Check className="size-3.5" /> : <X className="size-3.5" />}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-3">
                          Q{String(index + 1).padStart(2, "0")}
                        </span>
                        <Badge variant="ghost">{question.topic}</Badge>
                        <Badge variant={difficultyVariant(question.difficulty)}>
                          {question.difficulty}
                        </Badge>
                      </div>
                      <p className="mt-1.5 text-[12.5px] font-medium leading-relaxed text-ink">
                        {question.question}
                      </p>

                      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                        <div
                          className={cn(
                            "rounded-lg border px-2.5 py-2",
                            isCorrect
                              ? "border-accent/20 bg-accent/[0.04]"
                              : "border-red/20 bg-red/[0.04]",
                          )}
                        >
                          <p className="eyebrow">Your answer</p>
                          <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-2">
                            {chosen !== null ? question.options[chosen] : "No answer recorded"}
                          </p>
                        </div>
                        <div className="rounded-lg border border-accent/20 bg-accent/[0.04] px-2.5 py-2">
                          <p className="eyebrow">Correct answer</p>
                          <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-2">
                            {question.options[question.answer]}
                          </p>
                        </div>
                      </div>

                      <p className="mt-2 text-[11.5px] leading-relaxed text-ink-2">
                        {question.explanation}
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button variant="ghost" onClick={backToStart}>
            <X className="size-3.5" /> Back to start
          </Button>
          <p className="ml-auto font-mono text-[9.5px] text-ink-3">
            Recent attempts are kept on this device.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1080px] px-4 py-6 sm:px-6 sm:py-7">
      <header className="max-w-2xl">
        <p className="eyebrow flex items-center gap-1.5">
          <GraduationCap className="size-3" /> Practice / Interview
        </p>
        <h1 className="mt-1.5 text-balance text-[27px] font-semibold tracking-[-0.03em] text-ink sm:text-[32px]">
          Interview mode
        </h1>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-2">
          A focused Git interview drill built from {interviewQuestions.length} real questions. Pick a
          set, answer one at a time, and see the explanation immediately — no timer, no random data
          before you click start.
        </p>
      </header>

      <div className="mt-5 grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <section className="relative overflow-hidden rounded-2xl border border-line bg-surface/60 p-5 sm:p-6">
          <div className="pointer-events-none absolute inset-0 bg-grid opacity-[0.12]" />
          <div className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-accent/10 blur-[90px]" />

          <div className="relative">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent">
                <Sparkles /> {interviewQuestions.length} questions in bank
              </Badge>
              <Badge variant="ghost">No timer</Badge>
              <Badge variant="ghost">Explanations included</Badge>
            </div>

            <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.02em] text-ink">
              How the session works
            </h2>
            <p className="mt-1.5 max-w-xl text-[12px] leading-relaxed text-ink-2">
              Each run samples a shuffled subset from the bank. You answer one question at a time;
              the correct option and explanation appear as soon as you commit. The last question
              records the result once.
            </p>

            <ol className="mt-4 grid gap-2 sm:grid-cols-3">
              {[
                {
                  title: "Pick a set",
                  copy: "5 for a quick check, 8 for a full run.",
                },
                {
                  title: "Answer & learn",
                  copy: "Options lock after selection so the review stays honest.",
                },
                {
                  title: "Review",
                  copy: "See your score, pass status, and every explanation.",
                },
              ].map((step, index) => (
                <li key={step.title} className="rounded-xl border border-line bg-inset/45 p-3">
                  <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-accent/80">
                    {String(index + 1).padStart(2, "0")}
                  </p>
                  <p className="mt-1 text-[11.5px] font-medium text-ink">{step.title}</p>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-ink-3">{step.copy}</p>
                </li>
              ))}
            </ol>

            <Separator className="my-4" />

            <fieldset>
              <legend className="eyebrow">Session length</legend>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:max-w-[330px]">
                {QUESTION_COUNTS.map((count) => {
                  const active = questionCount === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setQuestionCount(count)}
                      aria-pressed={active}
                      className={cn(
                        "rounded-xl border p-3 text-left transition-colors",
                        active
                          ? "border-accent/40 bg-accent/[0.07] text-ink"
                          : "border-line bg-inset/40 text-ink-2 hover:border-line-strong hover:bg-surface-2/60 hover:text-ink",
                      )}
                    >
                      <span className="flex items-baseline gap-1 font-mono text-[20px] leading-none">
                        {count}
                        <span className="text-[9px] uppercase tracking-[0.12em] text-ink-3">
                          questions
                        </span>
                      </span>
                      <span className="mt-1 block text-[10px] text-ink-3">
                        {count === 5 ? "Quick check" : "Full session"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button onClick={() => startSession()}>
                <Play /> Start {questionCount}-question session
              </Button>
              <p className="font-mono text-[9.5px] text-ink-3">
                Randomized from {interviewQuestions.length} · pass at {PASS_THRESHOLD}%
              </p>
            </div>
          </div>
        </section>

        <aside className="space-y-4">
          <section className="panel p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow flex items-center gap-1.5">
                <History className="size-3" /> Recent attempts
              </p>
              <Badge variant="ghost">{interviewResults.length}</Badge>
            </div>

            {recentAttempts.length === 0 ? (
              <div className="mt-3 rounded-lg border border-line bg-inset/40 p-3">
                <p className="text-[11.5px] font-medium text-ink-2">No attempts recorded yet.</p>
                <p className="mt-1 text-[10.5px] leading-relaxed text-ink-3">
                  Finish a session and it will appear here with its score and timestamp.
                </p>
              </div>
            ) : (
              <ul className="mt-3 space-y-1.5">
                {recentAttempts.map((result, index) => {
                  const attemptPct = pct(result.score, result.total);
                  const attemptPassed = attemptPct >= PASS_THRESHOLD;
                  return (
                    <li
                      key={`${result.at}-${index}`}
                      className="flex items-center gap-2.5 rounded-lg border border-line bg-inset/40 px-2.5 py-2"
                    >
                      <span
                        className={cn(
                          "size-1.5 shrink-0 rounded-full",
                          attemptPassed ? "bg-accent" : "bg-amber",
                        )}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[11px] tabular-nums text-ink">
                          {result.score}/{result.total}
                          <span className="text-ink-3"> · {attemptPct}%</span>
                        </p>
                        <p className="font-mono text-[8.5px] text-ink-3">
                          {formatDateTime(result.at)}
                        </p>
                      </div>
                      <Badge variant={attemptPassed ? "accent" : "ghost"}>
                        {attemptPassed ? "pass" : "practice"}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="panel p-4">
            <p className="eyebrow flex items-center gap-1.5">
              <Target className="size-3" /> Your benchmark
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-line bg-inset/50 p-2.5 text-center">
                <p className="font-mono text-[20px] font-semibold leading-none text-ink">
                  {bestPercentage}%
                </p>
                <p className="mt-1 text-[8px] uppercase tracking-[0.12em] text-ink-3">best score</p>
              </div>
              <div className="rounded-lg border border-line bg-inset/50 p-2.5 text-center">
                <p className="font-mono text-[20px] font-semibold leading-none text-ink">
                  {interviewResults.length}
                </p>
                <p className="mt-1 text-[8px] uppercase tracking-[0.12em] text-ink-3">attempts</p>
              </div>
            </div>
            <p className="mt-3 text-[10.5px] leading-relaxed text-ink-3">
              A score of {PASS_THRESHOLD}% or higher also satisfies the Interview Ready achievement.
              Results persist locally across reloads.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
