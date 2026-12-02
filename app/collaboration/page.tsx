import type { Metadata } from "next";
import { CollaborationHub } from "@/components/collaboration/collaboration-hub";

export const metadata: Metadata = {
  title: "Collaboration",
  description: "Review and merge real pull requests across a shared multi-developer simulation.",
};

export default function CollaborationPage() {
  return <CollaborationHub />;
}
