import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MissionWorkspace } from "@/components/missions/mission-workspace";
import { challenges, getChallenge } from "@/lib/content/challenges";

export function generateStaticParams() {
  return challenges.map((challenge) => ({ slug: challenge.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const challenge = getChallenge(slug);
  if (!challenge) return { title: "Challenge not found" };
  return { title: challenge.title, description: challenge.description };
}

export default async function ChallengePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!getChallenge(slug)) notFound();
  return <MissionWorkspace kind="challenge" slug={slug} />;
}
