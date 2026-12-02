"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { runCommand } from "@/lib/git-engine/engine";
import { createSeedSimulation } from "@/lib/git-engine/seed";
import type {
  CommandResult,
  InteractiveRebaseItem,
  Simulation,
} from "@/lib/git-engine/types";

export type BottomTab = "terminal" | "diff" | "internals";

interface PersistedSimulationState {
  sim: Simulation;
  history: string[];
  selectedPath: string | null;
  selectedCommit: string | null;
  openFiles: string[];
  terminalHeight: number;
  bottomTab: BottomTab;
}

export interface SimulationStore extends PersistedSimulationState {
  hydrated: boolean;
  undoStack: Simulation[];
  redoStack: Simulation[];
  lastResult: CommandResult | null;
  setHydrated: (hydrated: boolean) => void;
  run: (input: string, options?: { silent?: boolean }) => CommandResult;
  runMany: (commands: string[]) => CommandResult[];
  applyInteractivePlan: (upstreamRef: string, plan: InteractiveRebaseItem[]) => CommandResult;
  resetSimulation: () => void;
  switchDeveloper: (id: string) => void;
  selectFile: (path: string | null) => void;
  selectCommit: (hash: string | null) => void;
  openFile: (path: string) => void;
  closeFile: (path: string) => void;
  writeFile: (path: string, content: string) => void;
  deleteFile: (path: string) => void;
  setTerminalHeight: (height: number) => void;
  setBottomTab: (tab: BottomTab) => void;
  undo: () => boolean;
  redo: () => boolean;
  replaceSimulation: (sim: Simulation) => void;
  updatePullRequests: (updater: (sim: Simulation) => void) => void;
}

const initialSimulation = () => createSeedSimulation();

function activeWorkspace(sim: Simulation) {
  return sim.developers.find((developer) => developer.id === sim.activeDeveloperId) ?? sim.developers[0];
}

function cloneSim(sim: Simulation): Simulation {
  return structuredClone(sim);
}

export const useSimulation = create<SimulationStore>()(
  persist(
    (set, get) => ({
      sim: initialSimulation(),
      history: [],
      selectedPath: null,
      selectedCommit: null,
      openFiles: [],
      terminalHeight: 300,
      bottomTab: "terminal",
      hydrated: false,
      undoStack: [],
      redoStack: [],
      lastResult: null,

      setHydrated: (hydrated) => set({ hydrated }),

      run: (input, options = {}) => {
        const state = get();
        const next = cloneSim(state.sim);
        const result = runCommand(next, input, {
          history: state.history,
          developerId: state.sim.activeDeveloperId,
        });
        const developer = activeWorkspace(next);
        const hasFile = state.selectedPath
          ? developer?.repo.workingTree[state.selectedPath] !== undefined
          : false;
        set({
          sim: next,
          history: input.trim() ? [...state.history, input.trim()].slice(-120) : state.history,
          lastResult: result,
          undoStack: [...state.undoStack, state.sim].slice(-40),
          redoStack: [],
          selectedPath: hasFile ? state.selectedPath : null,
        });
        if (!options.silent) {
          // Consumers observe lastResult; the terminal also prints it directly.
        }
        return result;
      },

      runMany: (commands) => {
        const state = get();
        const next = cloneSim(state.sim);
        const results: CommandResult[] = [];
        let history = state.history;
        for (const command of commands) {
          results.push(
            runCommand(next, command, {
              history,
              developerId: next.activeDeveloperId,
            }),
          );
          if (command.trim()) history = [...history, command.trim()].slice(-120);
        }
        set({
          sim: next,
          history,
          lastResult: results[results.length - 1] ?? state.lastResult,
          undoStack: [...state.undoStack, state.sim].slice(-40),
          redoStack: [],
        });
        return results;
      },

      applyInteractivePlan: (upstreamRef, plan) => {
        const state = get();
        const next = cloneSim(state.sim);
        const result = runCommand(next, `git rebase -i ${upstreamRef}`, {
          history: state.history,
          developerId: state.sim.activeDeveloperId,
          interactivePlan: plan,
        });
        set({
          sim: next,
          lastResult: result,
          undoStack: [...state.undoStack, state.sim].slice(-40),
          redoStack: [],
          history: [...state.history, `git rebase -i ${upstreamRef}`].slice(-120),
        });
        return result;
      },

      resetSimulation: () =>
        set({
          sim: initialSimulation(),
          history: [],
          selectedPath: null,
          selectedCommit: null,
          openFiles: [],
          undoStack: [],
          redoStack: [],
          lastResult: null,
        }),

      switchDeveloper: (id) => {
        const state = get();
        if (!state.sim.developers.some((developer) => developer.id === id)) return;
        set({
          sim: { ...state.sim, activeDeveloperId: id },
          selectedPath: null,
          selectedCommit: null,
          openFiles: [],
        });
      },

      selectFile: (path) => set({ selectedPath: path }),

      selectCommit: (hash) => set({ selectedCommit: hash }),

      openFile: (path) =>
        set((state) => ({
          selectedPath: path,
          openFiles: state.openFiles.includes(path)
            ? state.openFiles
            : [...state.openFiles, path].slice(-8),
        })),

      closeFile: (path) =>
        set((state) => {
          const openFiles = state.openFiles.filter((item) => item !== path);
          const selectedPath =
            state.selectedPath === path ? openFiles[openFiles.length - 1] ?? null : state.selectedPath;
          return { openFiles, selectedPath };
        }),

      writeFile: (path, content) => {
        const state = get();
        const developer = activeWorkspace(state.sim);
        if (!developer) return;
        if (developer.repo.workingTree[path] === content) return;
        const next = cloneSim(state.sim);
        const target = activeWorkspace(next);
        if (!target) return;
        target.repo.workingTree[path] = content;
        set({
          sim: next,
          undoStack: [...state.undoStack, state.sim].slice(-40),
          redoStack: [],
          selectedPath: path,
          openFiles: state.openFiles.includes(path)
            ? state.openFiles
            : [...state.openFiles, path].slice(-8),
        });
      },

      deleteFile: (path) => {
        const state = get();
        if (!activeWorkspace(state.sim)) return;
        const next = cloneSim(state.sim);
        const target = activeWorkspace(next);
        if (!target) return;
        delete target.repo.workingTree[path];
        set({
          sim: next,
          undoStack: [...state.undoStack, state.sim].slice(-40),
          redoStack: [],
          selectedPath: state.selectedPath === path ? null : state.selectedPath,
          openFiles: state.openFiles.filter((item) => item !== path),
        });
      },

      setTerminalHeight: (height) =>
        set({ terminalHeight: Math.min(620, Math.max(150, Math.round(height))) }),

      setBottomTab: (bottomTab) => set({ bottomTab }),

      undo: () => {
        const state = get();
        const previous = state.undoStack[state.undoStack.length - 1];
        if (!previous) return false;
        set({
          sim: previous,
          undoStack: state.undoStack.slice(0, -1),
          redoStack: [...state.redoStack, state.sim].slice(-40),
          lastResult: null,
        });
        return true;
      },

      redo: () => {
        const state = get();
        const next = state.redoStack[state.redoStack.length - 1];
        if (!next) return false;
        set({
          sim: next,
          undoStack: [...state.undoStack, state.sim].slice(-40),
          redoStack: state.redoStack.slice(0, -1),
          lastResult: null,
        });
        return true;
      },

      replaceSimulation: (sim) =>
        set({
          sim,
          history: [],
          selectedPath: null,
          selectedCommit: null,
          openFiles: [],
          undoStack: [],
          redoStack: [],
          lastResult: null,
        }),

      updatePullRequests: (updater) => {
        const state = get();
        const next = cloneSim(state.sim);
        updater(next);
        set({ sim: next });
      },
    }),
    {
      name: "gitverse-simulation-v1",
      version: 1,
      skipHydration: true,
      partialize: (state): PersistedSimulationState => ({
        sim: state.sim,
        history: state.history,
        selectedPath: state.selectedPath,
        selectedCommit: state.selectedCommit,
        openFiles: state.openFiles,
        terminalHeight: state.terminalHeight,
        bottomTab: state.bottomTab,
      }),
    },
  ),
);

export function useActiveDeveloper() {
  return useSimulation((state) =>
    state.sim.developers.find((developer) => developer.id === state.sim.activeDeveloperId),
  );
}

export function useActiveRepo() {
  return useSimulation(
    (state) =>
      (state.sim.developers.find((developer) => developer.id === state.sim.activeDeveloperId) ??
        state.sim.developers[0])?.repo,
  );
}

export function useSelectedFileContent() {
  return useSimulation((state) => {
    const repo =
      (state.sim.developers.find((developer) => developer.id === state.sim.activeDeveloperId) ??
        state.sim.developers[0])?.repo;
    if (!repo || !state.selectedPath) return null;
    return repo.workingTree[state.selectedPath] ?? null;
  });
}
