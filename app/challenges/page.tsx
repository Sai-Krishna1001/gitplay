import type { Metadata } from "next";
import { MissionIndex } from "@/components/missions/mission-index";

export const metadata: Metadata = {
  title: "Challenges",
  description: "Practice focused Git challenges with state-based validation.",
};

export default function ChallengesPage() {
  return <MissionIndex kind="challenge" />;
}
