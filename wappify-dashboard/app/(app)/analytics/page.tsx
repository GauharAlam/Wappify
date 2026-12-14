import type { Metadata } from "next";
import { Analytics } from "@/components/analytics/analytics";
import { PERIODS } from "@/components/analytics/periods";
import { requireStore } from "@/lib/auth";
import { getAnalytics } from "@/lib/queries/analytics";
import { one } from "@/lib/utils";

export const metadata: Metadata = { title: "Analytics" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const { org } = await requireStore();
  const asked = Number(one((await searchParams).days));
  const days = PERIODS.find((period) => period === asked) ?? 30;
  return <Analytics initial={await getAnalytics(org.id, org.timezone, days)} />;
}
