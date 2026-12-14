import "server-only";
import { prisma, type CampaignStatus, type Prisma, type RecipientStatus } from "@wappify/db";
import { campaignLimit, parseAudience, type Audience } from "@wappify/core";
import { campaignMessagesThisMonth } from "@wappify/core/server";
import { ApiError } from "@/lib/api";
import { contactName, memberName, memberSelect } from "./people";

export interface CampaignRow {
  id: string;
  name: string;
  body: string;
  templateSid: string | null;
  audience: Audience;
  audienceLabel: string;
  status: CampaignStatus;
  scheduledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  createdBy: string | null;
  /** Reached is everyone it was sent to; delivered and read are subsets of it. */
  stats: { total: number; waiting: number; reached: number; delivered: number; read: number; failed: number; skipped: number };
}

export interface CampaignDetail extends CampaignRow {
  /** Why people were left out or not reached, most common first. */
  reasons: { reason: string; count: number }[];
  recipients: { id: string; contactId: string; name: string; status: RecipientStatus; reason: string | null; sentAt: string | null }[];
}

export interface CampaignUsage {
  used: number;
  limit: number | null;
}

const include = { createdBy: { select: memberSelect } } satisfies Prisma.CampaignInclude;

function audienceLabel(audience: Audience, tagNames: Map<string, string>): string {
  switch (audience.kind) {
    case "all":
      return "All customers";
    case "buyers":
      return "Have bought before";
    case "leads":
      return "Haven't bought yet";
    case "lapsed":
      return `Bought, but not in ${audience.days} days`;
    case "tag":
      return `Tagged ${tagNames.get(audience.tagId) ?? "(deleted tag)"}`;
    case "contacts":
      return `${audience.contactIds.length} chosen ${audience.contactIds.length === 1 ? "customer" : "customers"}`;
  }
}

async function toRows(orgId: string, campaigns: Prisma.CampaignGetPayload<{ include: typeof include }>[]): Promise<CampaignRow[]> {
  const [groups, tags] = await Promise.all([
    prisma.campaignRecipient.groupBy({
      by: ["campaignId", "status"],
      where: { campaignId: { in: campaigns.map((c) => c.id) } },
      _count: true,
    }),
    prisma.tag.findMany({ where: { orgId }, select: { id: true, name: true } }),
  ]);
  const tagNames = new Map(tags.map((tag) => [tag.id, tag.name]));

  return campaigns.map((campaign) => {
    const count = (...statuses: RecipientStatus[]) =>
      groups
        .filter((g) => g.campaignId === campaign.id && statuses.includes(g.status))
        .reduce((sum, g) => sum + g._count, 0);
    const audience = parseAudience(campaign.audience) ?? { kind: "all" as const };
    const reached = count("SENT", "DELIVERED", "READ");
    return {
      id: campaign.id,
      name: campaign.name,
      body: campaign.body,
      templateSid: campaign.templateSid,
      audience,
      audienceLabel: audienceLabel(audience, tagNames),
      status: campaign.status,
      scheduledAt: campaign.scheduledAt?.toISOString() ?? null,
      startedAt: campaign.startedAt?.toISOString() ?? null,
      completedAt: campaign.completedAt?.toISOString() ?? null,
      createdAt: campaign.createdAt.toISOString(),
      createdBy: campaign.createdBy ? memberName(campaign.createdBy) : null,
      stats: {
        waiting: count("PENDING", "SENDING"),
        reached,
        delivered: count("DELIVERED", "READ"),
        read: count("READ"),
        failed: count("FAILED"),
        skipped: count("SKIPPED"),
        total: reached + count("PENDING", "SENDING", "FAILED", "SKIPPED"),
      },
    };
  });
}

export async function listCampaigns(orgId: string): Promise<CampaignRow[]> {
  const campaigns = await prisma.campaign.findMany({ where: { orgId }, include, orderBy: { createdAt: "desc" }, take: 200 });
  return toRows(orgId, campaigns);
}

export async function getCampaign(orgId: string, id: string): Promise<CampaignDetail> {
  const campaign = await prisma.campaign.findFirst({ where: { id, orgId }, include });
  if (!campaign) throw new ApiError(404, "We couldn't find that campaign.");
  const [[row], reasons, recipients] = await Promise.all([
    toRows(orgId, [campaign]),
    prisma.campaignRecipient.groupBy({
      by: ["reason"],
      where: { campaignId: id, reason: { not: null } },
      _count: true,
      orderBy: { _count: { reason: "desc" } },
    }),
    prisma.campaignRecipient.findMany({
      where: { campaignId: id },
      include: { contact: true },
      orderBy: [{ sentAt: { sort: "desc", nulls: "last" } }, { id: "asc" }],
      take: 200,
    }),
  ]);
  return {
    ...row,
    reasons: reasons.map((r) => ({ reason: r.reason ?? "", count: r._count })),
    recipients: recipients.map((r) => ({
      id: r.id,
      contactId: r.contactId,
      name: contactName(r.contact),
      status: r.status,
      reason: r.reason,
      sentAt: r.sentAt?.toISOString() ?? null,
    })),
  };
}

export async function getCampaignUsage(orgId: string): Promise<CampaignUsage> {
  const [used, subscription] = await Promise.all([
    campaignMessagesThisMonth(orgId),
    prisma.subscription.findUnique({ where: { orgId } }),
  ]);
  return { used, limit: campaignLimit(subscription) };
}
