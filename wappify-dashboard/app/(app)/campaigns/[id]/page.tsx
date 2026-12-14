import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CampaignEditor } from "@/components/campaigns/editor";
import { CampaignResults } from "@/components/campaigns/results";
import { ApiError } from "@/lib/api";
import { isManager, requireStore } from "@/lib/auth";
import { getCampaign } from "@/lib/queries/campaigns";

export const metadata: Metadata = { title: "Campaign" };

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { org, member } = await requireStore();
  const campaign = await getCampaign(org.id, (await params).id).catch((error: unknown) => {
    if (error instanceof ApiError) notFound();
    throw error;
  });
  return campaign.status === "DRAFT" && isManager(member.role) ? (
    <CampaignEditor key={campaign.id} draft={campaign} />
  ) : (
    <CampaignResults initial={campaign} />
  );
}
