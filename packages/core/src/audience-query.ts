import { prisma, type Prisma } from "@wappify/db";
import type { Audience } from "./audience";
import { REVENUE_STATUSES } from "./orders";
import { SERVICE_WINDOW_MS } from "./window";

const paid = { status: { in: [...REVENUE_STATUSES] } } satisfies Prisma.OrderWhereInput;

/** Who is in a segment, whether or not we may message them. */
export function segmentWhere(audience: Audience): Prisma.ContactWhereInput {
  switch (audience.kind) {
    case "all":
      return {};
    case "buyers":
      return { orders: { some: paid } };
    case "leads":
      return { orders: { none: paid } };
    case "lapsed": {
      const since = new Date(Date.now() - audience.days * 24 * 60 * 60 * 1000);
      return { AND: [{ orders: { some: paid } }, { orders: { none: { ...paid, createdAt: { gte: since } } } }] };
    }
    case "tag":
      return { conversations: { some: { tags: { some: { tagId: audience.tagId } } } } };
    case "contacts":
      return { id: { in: audience.contactIds } };
  }
}

/** Everyone a campaign may message: real, not opted out, and in the segment. */
export const audienceWhere = (orgId: string, audience: Audience): Prisma.ContactWhereInput => ({
  orgId,
  isTest: false,
  optedOutAt: null,
  ...segmentWhere(audience),
});

export async function audienceSize(orgId: string, audience: Audience) {
  const where = audienceWhere(orgId, audience);
  const [total, inWindow] = await Promise.all([
    prisma.contact.count({ where }),
    prisma.contact.count({
      where: { AND: [where, { lastInboundAt: { gt: new Date(Date.now() - SERVICE_WINDOW_MS) } }] },
    }),
  ]);
  return { total, inWindow };
}

/** Campaign messages that left the building this calendar month. */
export function campaignMessagesThisMonth(orgId: string, now = new Date()): Promise<number> {
  return prisma.campaignRecipient.count({
    where: {
      campaign: { orgId },
      sentAt: { gte: new Date(now.getFullYear(), now.getMonth(), 1) },
    },
  });
}
