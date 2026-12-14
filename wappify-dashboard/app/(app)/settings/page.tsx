import type { Metadata } from "next";
import { General } from "@/components/settings/general";
import { requireManager } from "@/lib/auth";
import { getSettings } from "@/lib/queries/store";

export const metadata: Metadata = { title: "Settings" };

/** Node still lists India under its old name. */
const timezones = Intl.supportedValuesOf("timeZone").map((zone) => (zone === "Asia/Calcutta" ? "Asia/Kolkata" : zone));

export default async function GeneralPage() {
  const { org } = await requireManager();
  return <General settings={getSettings(org)} timezones={[...new Set([...timezones, org.timezone])].sort()} />;
}
