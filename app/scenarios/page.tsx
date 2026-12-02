import type { Metadata } from "next";
import { MissionIndex } from "@/components/missions/mission-index";

export const metadata: Metadata = {
  title: "Scenarios",
  description: "Resolve realistic Git incidents in isolated simulation repositories.",
};

export default function ScenariosPage() {
  return <MissionIndex kind="scenario" />;
}
