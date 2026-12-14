import type { Metadata } from "next";
import type { BusinessHours } from "@wappify/core";
import { Rules } from "@/components/assistant/rules";
import { requireStore } from "@/lib/auth";
import { listRules } from "@/lib/queries/rules";

export const metadata: Metadata = { title: "Assistant rules" };

export default async function RulesPage() {
  const { org } = await requireStore();
  const hours = org.businessHoursSchedule as BusinessHours | null;
  return <Rules initial={await listRules(org.id)} hasHours={Boolean(hours?.enabled)} />;
}
