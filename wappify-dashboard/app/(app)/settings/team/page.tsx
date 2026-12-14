import type { Metadata } from "next";
import { Team } from "@/components/settings/team";
import { requireManager } from "@/lib/auth";
import { listTeam } from "@/lib/queries/team";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  const { org } = await requireManager();
  return <Team initial={await listTeam(org.id)} />;
}
