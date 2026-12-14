import type { Metadata } from "next";
import { WhatsApp } from "@/components/settings/whatsapp";
import { requireManager } from "@/lib/auth";
import { getSettings } from "@/lib/queries/store";

export const metadata: Metadata = { title: "WhatsApp settings" };

export default async function WhatsAppPage() {
  const { org } = await requireManager();
  return <WhatsApp settings={getSettings(org)} />;
}
