import { prisma } from "@wappify/db";
import { addMonths } from "date-fns";
import { z } from "zod";
import { ApiError, userApi } from "@/lib/api";

/** Approves or turns down UPI subscription payments, and can end a plan immediately. */
export const PATCH = userApi(
  { platformAdmin: true, body: z.object({ action: z.enum(["approve", "reject", "end"]) }) },
  async ({ session, params, body: { action } }) => {
    const current = await prisma.subscription.findUnique({ where: { id: params.id } });
    if (!current) throw new ApiError(404, "That subscription no longer exists.");
    const now = new Date();

    if (action !== "end" && (current.status !== "PENDING" || current.paymentMethod !== "UPI")) {
      throw new ApiError(409, "This payment has already been reviewed.");
    }
    const tier = current.requestedTier ?? current.planTier;
    // Renewing the same plan early adds a month to the end; changing plan starts a new month today.
    const renewing = tier === current.planTier && current.currentPeriodEnd && current.currentPeriodEnd > now;
    const start = renewing ? current.currentPeriodEnd! : now;

    const data = {
      approve: {
        status: "ACTIVE" as const,
        planTier: tier,
        requestedTier: null,
        currentPeriodStart: start,
        currentPeriodEnd: addMonths(start, 1),
      },
      reject: { status: "CANCELLED" as const, requestedTier: null, upiTransactionRef: null },
      end: { status: "CANCELLED" as const, requestedTier: null, cancelledAt: now, currentPeriodEnd: now },
    }[action];

    await prisma.$transaction([
      prisma.subscription.update({ where: { id: current.id }, data }),
      prisma.auditLog.create({
        data: { orgId: current.orgId, userId: session.user.id, action: `PLAN_${action.toUpperCase()}`, entity: "Subscription", entityId: current.id },
      }),
    ]);
  },
);
