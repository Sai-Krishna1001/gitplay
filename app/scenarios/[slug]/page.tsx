import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MissionWorkspace } from "@/components/missions/mission-workspace";
import { getScenario, scenarios } from "@/lib/content/scenarios";

export function generateStaticParams() {
  return scenarios.map((scenario) => ({ slug: scenario.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const scenario = getScenario(slug);
  if (!scenario) return { title: "Scenario not found" };
  return { title: scenario.title, description: scenario.description };
}

export default async function ScenarioPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!getScenario(slug)) notFound();
  return <MissionWorkspace kind="scenario" slug={slug} />;
}
