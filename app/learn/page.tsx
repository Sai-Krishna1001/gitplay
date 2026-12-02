import type { Metadata } from "next";
import { LearnIndex } from "@/components/learn/learn-index";

export const metadata: Metadata = {
  title: "Learning path",
  description:
    "Ten focused Git lessons covering the object model, branching, collaboration, recovery, and release workflows.",
};

export default function LearnPage() {
  return <LearnIndex />;
}
