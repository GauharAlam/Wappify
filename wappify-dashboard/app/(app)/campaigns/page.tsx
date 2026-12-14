import type { Metadata } from "next";
import { Campaigns } from "@/components/campaigns/campaigns";
import { requireStore } from "@/lib/auth";
import { getCampaignUsage, listCampaigns } from "@/lib/queries/campaigns";

export const metadata: Metadata = { title: "Campaigns" };

export default async function CampaignsPage() {
  const { org } = await requireStore();
  const [campaigns, usage] = await Promise.all([listCampaigns(org.id), getCampaignUsage(org.id)]);
  return <Campaigns initial={campaigns} usage={usage} />;
}
