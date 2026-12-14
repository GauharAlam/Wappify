import { prisma } from "@wappify/db";
import { z } from "zod";
import { api, ApiError, MANAGERS } from "@/lib/api";
import { createSubscription } from "@/lib/billing";

/** Starts a card subscription. Nothing changes until Razorpay's webhook says it's active. */
export const POST = api({ roles: MANAGERS, body: z.object({ tier: z.enum(["STARTER", "PRO"]) }) }, async ({ session, body: { tier } }) => {
  const orgId = session.org.id;
  const current = await prisma.subscription.findUnique({ where: { orgId } });
  if (current?.paymentMethod === "RAZORPAY" && ["ACTIVE", "AUTHENTICATED"].includes(current.status)) {
    throw new ApiError(409, "You already have a plan. Cancel it first; you'll keep it until the end of the month you've paid for.");
  }

  const created = await createSubscription(tier, session.org);
  const data = {
    status: "CREATED" as const,
    paymentMethod: "RAZORPAY",
    requestedTier: tier,
    razorpaySubscriptionId: created.id,
    razorpayPlanId: created.plan_id,
    razorpayCustomerId: created.customer_id,
    cancelledAt: null,
  };
  await prisma.subscription.upsert({ where: { orgId }, update: data, create: { ...data, orgId } });
  return { checkoutUrl: created.short_url };
});
