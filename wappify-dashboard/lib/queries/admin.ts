import "server-only";
import { prisma } from "@wappify/db";
import { isPaidUp, PLANS, type PlanTierKey } from "@wappify/core";

export interface PlanRow {
  id: string;
  store: string;
  storeCode: string;
  owner: string | null;
  tier: PlanTierKey;
  requested: PlanTierKey | null;
  status: string;
  method: string;
  reference: string | null;
  renewsAt: string | null;
  live: boolean;
  /** A UPI payment someone has to match with the bank. */
  toCheck: boolean;
  /** What that payment should be. */
  due: number | null;
}

export interface AdminOverview {
  stores: number;
  newStores: number;
  plans: PlanRow[];
  platformUpiId: string | null;
}

export async function getAdminOverview(): Promise<AdminOverview> {
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [stores, newStores, settings, subscriptions] = await Promise.all([
    prisma.organization.count(),
    prisma.organization.count({ where: { createdAt: { gte: monthAgo } } }),
    prisma.platformSettings.findUnique({ where: { id: "global" } }),
    prisma.subscription.findMany({
      include: { org: { select: { name: true, storeCode: true, members: { where: { role: "OWNER" }, select: { email: true }, take: 1 } } } },
      orderBy: { updatedAt: "desc" },
      take: 500,
    }),
  ]);
  const plans = subscriptions.map((sub): PlanRow => {
    const toCheck = sub.status === "PENDING" && sub.paymentMethod === "UPI";
    return {
      id: sub.id,
      store: sub.org.name,
      storeCode: sub.org.storeCode,
      owner: sub.org.members[0]?.email ?? null,
      tier: sub.planTier,
      requested: sub.requestedTier,
      status: sub.status,
      method: sub.paymentMethod,
      reference: sub.upiTransactionRef,
      renewsAt: sub.currentPeriodEnd?.toISOString() ?? null,
      live: isPaidUp(sub),
      toCheck,
      due: toCheck ? PLANS[sub.requestedTier ?? sub.planTier].priceInr : null,
    };
  });
  return { stores, newStores, plans, platformUpiId: settings?.adminUpiId ?? null };
}
