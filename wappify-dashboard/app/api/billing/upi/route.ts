import { Prisma, prisma } from "@wappify/db";
import { z } from "zod";
import { api, ApiError, MANAGERS } from "@/lib/api";
import { getBilling } from "@/lib/queries/store";
import { utrSchema } from "@/lib/schemas";

/** Records a UPI payment for a platform admin to check against the bank. */
export const POST = api(
  { roles: MANAGERS, body: z.object({ tier: z.enum(["STARTER", "PRO"]), reference: utrSchema }) },
  async ({ session, body: { tier, reference } }) => {
    const orgId = session.org.id;
    const current = await prisma.subscription.findUnique({ where: { orgId } });
    if (current?.paymentMethod === "RAZORPAY" && ["ACTIVE", "AUTHENTICATED"].includes(current.status)) {
      throw new ApiError(409, "Your plan is paid by card. Cancel it first to switch to UPI.");
    }
    const data = {
      status: "PENDING" as const,
      paymentMethod: "UPI",
      requestedTier: tier,
      upiTransactionRef: reference,
      cancelledAt: null,
    };
    try {
      await prisma.subscription.upsert({ where: { orgId }, update: data, create: { ...data, orgId } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ApiError(409, "This UTR has already been used for a payment.");
      }
      throw error;
    }
    return getBilling(orgId);
  },
);
