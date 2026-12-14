import { audienceSize } from "@wappify/core/server";
import { z } from "zod";
import { api, MANAGERS } from "@/lib/api";
import { getCampaignUsage } from "@/lib/queries/campaigns";
import { audienceSchema } from "@/lib/schemas";

/** How many people a campaign would reach if it went out now. */
export const POST = api({ roles: MANAGERS, body: z.object({ audience: audienceSchema }) }, async ({ session, body }) => {
  const [size, usage] = await Promise.all([audienceSize(session.org.id, body.audience), getCampaignUsage(session.org.id)]);
  return { ...size, usage };
});
