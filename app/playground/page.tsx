import type { Metadata } from "next";
import { Playground } from "@/components/workspace/playground";

export const metadata: Metadata = {
  title: "Playground",
  description: "A real Git simulation with a terminal, file explorer, Monaco editor, and commit graph.",
};

export default function PlaygroundPage() {
  return <Playground />;
}
