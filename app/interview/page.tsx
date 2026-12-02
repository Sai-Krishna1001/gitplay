import type { Metadata } from "next";
import { InterviewMode } from "@/components/interview/interview-mode";

export const metadata: Metadata = {
  title: "Interview mode",
};

export default function InterviewPage() {
  return <InterviewMode />;
}
