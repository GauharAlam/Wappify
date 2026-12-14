import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma, type SubscriptionStatus } from "@wappify/db";
import { safeEqual } from "@wappify/core/server";

const STATUSES: Record<string, SubscriptionStatus> = {
  created: "CREATED",
  authenticated: "AUTHENTICATED",
  active: "ACTIVE",
  pending: "PENDING",
  halted: "HALTED",
  cancelled: "CANCELLED",
  completed: "EXPIRED",
  expired: "EXPIRED",
  paused: "PAUSED",
};

interface SubscriptionEvent {
  payload?: {
    subscription?: { entity?: { id?: string; status?: string; current_start?: number | null; current_end?: number | null } };
  };
}

/** Razorpay tells us what happened to a store's card subscription. */
export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_BILLING_WEBHOOK_SECRET;
  const raw = await request.text();
  const expected = secret ? crypto.createHmac("sha256", secret).update(raw).digest("hex") : null;
  if (!expected || !safeEqual(request.headers.get("x-razorpay-signature") ?? "", expected)) {
    if (!secret) console.error("[billing] RAZORPAY_BILLING_WEBHOOK_SECRET is not set; refusing webhooks.");
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  const entity = (JSON.parse(raw) as SubscriptionEvent).payload?.subscription?.entity;
  const status = STATUSES[entity?.status ?? ""];
  const current = entity?.id ? await prisma.subscription.findUnique({ where: { razorpaySubscriptionId: entity.id } }) : null;
  if (!entity || !status || !current) return NextResponse.json({ data: "ignored" });

  const paid = status === "ACTIVE" || status === "AUTHENTICATED";
  // Razorpay keeps reporting a cancelled subscription as active until its last month runs out.
  const stillCancelled = current.status === "CANCELLED" && paid;
  await prisma.subscription.update({
    where: { id: current.id },
    data: {
      ...(stillCancelled ? {} : { status }),
      ...(paid && current.requestedTier ? { planTier: current.requestedTier, requestedTier: null } : {}),
      ...(entity.current_start ? { currentPeriodStart: new Date(entity.current_start * 1000) } : {}),
      ...(entity.current_end ? { currentPeriodEnd: new Date(entity.current_end * 1000) } : {}),
      ...(status === "CANCELLED" && !current.cancelledAt ? { cancelledAt: new Date() } : {}),
    },
  });
  return NextResponse.json({ data: "ok" });
}
