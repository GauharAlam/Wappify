import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PLAN_CONFIG } from "@/lib/razorpay-billing";
import { requireApiContext } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiContext({ requireOrg: true });
  if (!auth.ok) return auth.response;

  try {
    const [sub, settings] = await Promise.all([
      prisma.subscription.findUnique({ where: { orgId: auth.org.id } }),
      prisma.platformSettings.findUnique({ where: { id: "global" } }),
    ]);

    const adminUpiId = settings?.adminUpiId || null;

    if (!sub) {
      return NextResponse.json({
        success: true,
        hasSubscription: false,
        adminUpiId,
        subscription: null,
      });
    }

    const planInfo = PLAN_CONFIG[sub.planTier as keyof typeof PLAN_CONFIG];

    return NextResponse.json({
      success: true,
      hasSubscription: true,
      adminUpiId,
      subscription: {
        id: sub.id,
        planTier: sub.planTier,
        planName: planInfo?.name || sub.planTier,
        planPrice: planInfo?.price || 0,
        status: sub.status,
        currentPeriodStart: sub.currentPeriodStart,
        currentPeriodEnd: sub.currentPeriodEnd,
        trialEndsAt: sub.trialEndsAt,
        cancelledAt: sub.cancelledAt,
        createdAt: sub.createdAt,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch billing status";
    console.error("[BILLING API] Error fetching status:", message);
    return NextResponse.json(
      { success: false, message },
      { status: 500 },
    );
  }
}
