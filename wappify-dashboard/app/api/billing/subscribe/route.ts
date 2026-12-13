import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSubscription, PLAN_CONFIG } from "@/lib/razorpay-billing";
import { requireApiContext } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN"] });
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as { planTier?: unknown };
    const { planTier } = body;

    if (typeof planTier !== "string" || !["STARTER", "PRO"].includes(planTier)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Invalid plan tier. Use STARTER or PRO (Enterprise requires contacting sales).",
        },
        { status: 400 },
      );
    }

    const subscription = await prisma.subscription.findUnique({
      where: { orgId: auth.org.id },
    });

    if (
      subscription &&
      ["ACTIVE", "AUTHENTICATED", "CREATED"].includes(subscription.status)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: `You already have an ${subscription.status.toLowerCase()} subscription on the ${subscription.planTier} plan.`,
        },
        { status: 409 },
      );
    }

    const razorpaySub = await createSubscription({
      planTier: planTier as "STARTER" | "PRO",
      merchantEmail: auth.appUser.email || "",
      merchantName: auth.org.name,
      merchantId: auth.org.id,
    });

    const newSubscription = await prisma.subscription.upsert({
      where: { orgId: auth.org.id },
      create: {
        orgId: auth.org.id,
        planTier: planTier as "STARTER" | "PRO",
        status: "CREATED",
        paymentMethod: "RAZORPAY",
        razorpaySubscriptionId: razorpaySub.id,
        razorpayPlanId: razorpaySub.plan_id,
        razorpayCustomerId: razorpaySub.customer_id,
      },
      update: {
        planTier: planTier as "STARTER" | "PRO",
        status: "CREATED",
        paymentMethod: "RAZORPAY",
        razorpaySubscriptionId: razorpaySub.id,
        razorpayPlanId: razorpaySub.plan_id,
        razorpayCustomerId: razorpaySub.customer_id,
        cancelledAt: null,
      },
    });

    return NextResponse.json({
      success: true,
      subscriptionId: newSubscription.id,
      razorpaySubscriptionId: razorpaySub.id,
      checkoutUrl: razorpaySub.short_url,
      planTier,
      planName: PLAN_CONFIG[planTier as keyof typeof PLAN_CONFIG].name,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to create subscription";
    console.error("[BILLING API] Error creating subscription:", message);
    return NextResponse.json(
      { success: false, message },
      { status: 500 },
    );
  }
}
