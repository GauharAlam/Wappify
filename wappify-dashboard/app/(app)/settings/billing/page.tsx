import type { Metadata } from "next";
import { Billing } from "@/components/settings/billing";
import { requireManager } from "@/lib/auth";
import { getCampaignUsage } from "@/lib/queries/campaigns";
import { getBilling } from "@/lib/queries/store";

export const metadata: Metadata = { title: "Plan" };

export default async function BillingPage() {
  const { org } = await requireManager();
  const [billing, usage] = await Promise.all([getBilling(org.id), getCampaignUsage(org.id)]);
  return <Billing initial={billing} usage={usage} />;
}
