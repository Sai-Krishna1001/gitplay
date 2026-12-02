import type { Metadata } from "next";
import { ReferenceLibrary } from "@/components/reference/reference-library";

export const metadata: Metadata = {
  title: "Command reference",
  description:
    "A searchable Git command reference with syntax, examples, flags, related commands, and safety notes.",
};

type ReferencePageProps = {
  searchParams: Promise<{ q?: string | string[] }>;
};

export default async function ReferencePage({ searchParams }: ReferencePageProps) {
  const { q } = await searchParams;
  const initialQuery = Array.isArray(q) ? (q[0] ?? "") : (q ?? "");

  return <ReferenceLibrary key={initialQuery} initialQuery={initialQuery} />;
}
