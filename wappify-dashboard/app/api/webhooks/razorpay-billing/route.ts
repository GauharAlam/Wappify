import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { SubscriptionStatus } from "@prisma/client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function verifySignature(rawBody: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_BILLING_WEBHOOK_SECRET;

  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      console.error("[BILLING WEBHOOK] RAZORPAY_BILLING_WEBHOOK_SECRET is missing in production.");
      return false;
    }
    console.warn(
      "[BILLING WEBHOOK] RAZORPAY_BILLING_WEBHOOK_SECRET not set — skipping signature check outside production.",
    );
    return true;
  }

  if (!signature) {
    console.warn("[BILLING WEBHOOK] Missing X-Razorpay-Signature header.");
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(signature, "utf8");

  return (
    expectedBuf.length === receivedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, receivedBuf)
  );
}

const STATUS_MAP: Record<string, SubscriptionStatus> = {
  created: "CREATED",
  authenticated: "AUTHENTICATED",
  active: "ACTIVE",
  pending: "PENDING",
  halted: "HALTED",
  cancelled: "CANCELLED",
  expired: "EXPIRED",
  paused: "PAUSED",
};

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature") || "";

  if (!verifySignature(rawBody, signature)) {
    return NextResponse.json(
      { success: false, message: "Invalid signature" },
      { status: 400 },
    );
  }

  interface RazorpaySubscriptionWebhookEvent {
    event?: string;
    payload?: {
      subscription?: {
        entity?: {
          id?: string;
          status?: string;
          current_start?: number | null;
          current_end?: number | null;
        };
      };
    };
  }

  let event: RazorpaySubscriptionWebhookEvent;
  try {
    event = JSON.parse(rawBody) as RazorpaySubscriptionWebhookEvent;
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid JSON" },
      { status: 400 },
    );
  }

  const eventType: string = event?.event || "";

  try {
    const subscriptionEntity = event?.payload?.subscription?.entity;

    if (!subscriptionEntity) {
      return NextResponse.json({ success: true, message: "Ignored non-subscription event" });
    }

    const razorpaySubId: string = subscriptionEntity.id || "";
    const razorpayStatus: string = subscriptionEntity.status || "";
    const currentStart: number | null = subscriptionEntity.current_start ?? null;
    const currentEnd: number | null = subscriptionEntity.current_end ?? null;

    const mappedStatus = STATUS_MAP[razorpayStatus];
    if (!mappedStatus) {
      console.warn(`[BILLING WEBHOOK] Unknown status "${razorpayStatus}" — ignoring`);
      return NextResponse.json({ success: true, message: "Unknown status ignored" });
    }

    const existingSub = await prisma.subscription.findUnique({
      where: { razorpaySubscriptionId: razorpaySubId },
    });

    if (!existingSub) {
      console.warn(`[BILLING WEBHOOK] No subscription found for Razorpay ID: ${razorpaySubId}`);
      return NextResponse.json({ success: true, message: "Subscription not tracked" });
    }

    const updateData: {
      status: SubscriptionStatus;
      currentPeriodStart?: Date;
      currentPeriodEnd?: Date;
      cancelledAt?: Date;
    } = {
      status: mappedStatus,
    };

    if (currentStart) {
      updateData.currentPeriodStart = new Date(currentStart * 1000);
    }
    if (currentEnd) {
      updateData.currentPeriodEnd = new Date(currentEnd * 1000);
    }
    if (eventType === "subscription.cancelled") {
      updateData.cancelledAt = new Date();
    }

    await prisma.subscription.update({
      where: { id: existingSub.id },
      data: updateData,
    });

    console.log(`[BILLING WEBHOOK] Subscription ${existingSub.id} updated to ${mappedStatus} (${eventType})`);
    return NextResponse.json({ success: true, message: "Webhook processed" });
  } catch (error: unknown) {
    console.error("[BILLING WEBHOOK] Error processing event:", error);
    return NextResponse.json(
      { success: false, message: "Failed to process webhook" },
      { status: 500 },
    );
  }
}
