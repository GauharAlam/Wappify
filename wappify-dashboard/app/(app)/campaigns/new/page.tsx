import type { Metadata } from "next";
import { CampaignEditor } from "@/components/campaigns/editor";
import { requireManager } from "@/lib/auth";

export const metadata: Metadata = { title: "New campaign" };

export default async function NewCampaignPage() {
  await requireManager();
  return <CampaignEditor draft={{ id: null, name: "", body: "", templateSid: null, audience: { kind: "all" } }} />;
}
