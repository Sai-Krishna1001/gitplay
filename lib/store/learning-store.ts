"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface InterviewResult {
  score: number;
  total: number;
  at: number;
}

export interface LearningStore {
  completedLessons: string[];
  lessonAnswers: Record<string, number>;
  completedScenarios: string[];
  solvedChallenges: string[];
  challengeSolutions: Record<string, { commands: number; solvedAt: number }>;
  interviewResults: InterviewResult[];
  bookmarks: string[];
  hydrated: boolean;
  setHydrated: (hydrated: boolean) => void;
  completeLesson: (id: string) => void;
  answerLessonQuiz: (id: string, answer: number) => void;
  completeScenario: (id: string) => void;
  solveChallenge: (id: string, commandCount: number) => void;
  recordInterview: (score: number, total: number) => void;
  toggleBookmark: (id: string) => void;
  resetProgress: () => void;
}

export const useLearning = create<LearningStore>()(
  persist(
    (set, get) => ({
      completedLessons: [],
      lessonAnswers: {},
      completedScenarios: [],
      solvedChallenges: [],
      challengeSolutions: {},
      interviewResults: [],
      bookmarks: [],
      hydrated: false,

      setHydrated: (hydrated) => set({ hydrated }),

      completeLesson: (id) => {
        if (get().completedLessons.includes(id)) return;
        set((state) => ({ completedLessons: [...state.completedLessons, id] }));
      },

      answerLessonQuiz: (id, answer) =>
        set((state) => ({ lessonAnswers: { ...state.lessonAnswers, [id]: answer } })),

      completeScenario: (id) => {
        if (get().completedScenarios.includes(id)) return;
        set((state) => ({ completedScenarios: [...state.completedScenarios, id] }));
      },

      solveChallenge: (id, commandCount) => {
        const state = get();
        if (state.solvedChallenges.includes(id)) {
          set({
            challengeSolutions: {
              ...state.challengeSolutions,
              [id]: { commands: commandCount, solvedAt: Date.now() },
            },
          });
          return;
        }
        set({
          solvedChallenges: [...state.solvedChallenges, id],
          challengeSolutions: {
            ...state.challengeSolutions,
            [id]: { commands: commandCount, solvedAt: Date.now() },
          },
        });
      },

      recordInterview: (score, total) =>
        set((state) => ({
          interviewResults: [...state.interviewResults, { score, total, at: Date.now() }].slice(-20),
        })),

      toggleBookmark: (id) =>
        set((state) => ({
          bookmarks: state.bookmarks.includes(id)
            ? state.bookmarks.filter((bookmark) => bookmark !== id)
            : [...state.bookmarks, id],
        })),

      resetProgress: () =>
        set({
          completedLessons: [],
          lessonAnswers: {},
          completedScenarios: [],
          solvedChallenges: [],
          challengeSolutions: {},
          interviewResults: [],
          bookmarks: [],
        }),
    }),
    {
      name: "gitverse-learning-v1",
      version: 1,
      skipHydration: true,
      partialize: (state) => ({
        completedLessons: state.completedLessons,
        lessonAnswers: state.lessonAnswers,
        completedScenarios: state.completedScenarios,
        solvedChallenges: state.solvedChallenges,
        challengeSolutions: state.challengeSolutions,
        interviewResults: state.interviewResults,
        bookmarks: state.bookmarks,
      }),
    },
  ),
);

export const XP_PER_LESSON = 60;
export const XP_PER_SCENARIO = 120;
export const XP_PER_CHALLENGE = 150;

export function computeXp(state: Pick<LearningStore, "completedLessons" | "completedScenarios" | "solvedChallenges">) {
  return (
    state.completedLessons.length * XP_PER_LESSON +
    state.completedScenarios.length * XP_PER_SCENARIO +
    state.solvedChallenges.length * XP_PER_CHALLENGE
  );
}
