import type { Metadata } from "next";
import { Payments } from "@/components/settings/payments";
import { requireManager } from "@/lib/auth";
import { getSettings } from "@/lib/queries/store";

export const metadata: Metadata = { title: "Payment settings" };

export default async function PaymentsPage() {
  const { org } = await requireManager();
  return <Payments settings={getSettings(org)} />;
}
