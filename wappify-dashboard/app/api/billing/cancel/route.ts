import { prisma } from "@wappify/db";
import { api, ApiError, MANAGERS } from "@/lib/api";
import { audit } from "@/lib/audit";
import { cancelAtPeriodEnd } from "@/lib/billing";
import { getBilling } from "@/lib/queries/store";

export const POST = api({ roles: MANAGERS }, async ({ session }) => {
  const orgId = session.org.id;
  const current = await prisma.subscription.findUnique({ where: { orgId } });
  if (!current || ["CANCELLED", "EXPIRED"].includes(current.status)) throw new ApiError(409, "There's no plan to cancel.");

  if (current.paymentMethod === "RAZORPAY" && current.razorpaySubscriptionId && current.status !== "CREATED") {
    await cancelAtPeriodEnd(current.razorpaySubscriptionId);
  }
  await prisma.subscription.update({
    where: { orgId },
    data: { status: "CANCELLED", cancelledAt: new Date(), requestedTier: null },
  });
  await audit(session, "CANCEL_PLAN", "Subscription", current.id);
  return getBilling(orgId);
});
