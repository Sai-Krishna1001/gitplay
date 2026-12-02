"use client";

import { useEffect, useState } from "react";
import { useSimulation } from "@/lib/store/simulation-store";
import { useLearning } from "@/lib/store/learning-store";

/**
 * Rehydrates the persisted Zustand stores after mount so server and client
 * markup match on the first render. Children render immediately with the
 * deterministic seed; persisted state arrives one tick later.
 */
export function HydrationGate({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      useSimulation.persist.rehydrate(),
      useLearning.persist.rehydrate(),
    ]).finally(() => {
      if (cancelled) return;
      useSimulation.getState().setHydrated(true);
      useLearning.getState().setHydrated(true);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div data-hydrated={ready ? "true" : "false"} className="contents">
      {children}
    </div>
  );
}
