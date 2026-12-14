import type { Metadata } from "next";
import { Hours } from "@/components/settings/hours";
import { requireManager } from "@/lib/auth";
import { getSettings } from "@/lib/queries/store";

export const metadata: Metadata = { title: "Opening hours" };

export default async function HoursPage() {
  const { org } = await requireManager();
  return <Hours initial={getSettings(org).hours} />;
}
