import { prisma } from "@wappify/db";
import { api, MANAGERS } from "@/lib/api";
import { getCampaign, listCampaigns } from "@/lib/queries/campaigns";
import { campaignSchema } from "@/lib/schemas";

export const GET = api({}, ({ session }) => listCampaigns(session.org.id));

export const POST = api({ roles: MANAGERS, body: campaignSchema }, async ({ session, body }) => {
  const campaign = await prisma.campaign.create({
    data: { ...body, orgId: session.org.id, createdById: session.member.id },
  });
  return getCampaign(session.org.id, campaign.id);
});
