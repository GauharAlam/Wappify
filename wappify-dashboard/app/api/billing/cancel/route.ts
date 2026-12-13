import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cancelSubscription } from "@/lib/razorpay-billing";
import { requireApiContext } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

export async function POST() {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN"] });
  if (!auth.ok) return auth.response;

  try {
    const sub = await prisma.subscription.findUnique({
      where: { orgId: auth.org.id },
    });

    if (!sub) {
      return NextResponse.json(
        { success: false, message: "No active subscription found." },
        { status: 404 },
      );
    }

    if (!["ACTIVE", "AUTHENTICATED", "PENDING"].includes(sub.status)) {
      return NextResponse.json(
        {
          success: false,
          message: `Subscription is already ${sub.status.toLowerCase()}.`,
        },
        { status: 400 },
      );
    }

    if (sub.razorpaySubscriptionId) {
      await cancelSubscription(sub.razorpaySubscriptionId, true);
    }

    await prisma.subscription.update({
      where: { id: sub.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
      },
    });

    return NextResponse.json({
      success: true,
      message:
        "Subscription cancelled. You will have access until the end of your current billing period.",
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to cancel subscription";
    console.error("[BILLING API] Error cancelling subscription:", message);
    return NextResponse.json(
      { success: false, message },
      { status: 500 },
    );
  }
}
