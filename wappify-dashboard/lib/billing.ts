import "server-only";
import type { PlanTierKey } from "@wappify/core";
import { ApiError } from "./api";

export type PaidTier = Exclude<PlanTierKey, "ENTERPRISE">;

interface RazorpaySubscription {
  id: string;
  plan_id: string;
  customer_id: string | null;
  short_url: string;
}

/** Wappify's own Razorpay account, for store subscriptions. Stores' customers pay the store directly. */
async function razorpay<T>(path: string, body: unknown): Promise<T> {
  const { RAZORPAY_PLATFORM_KEY_ID: keyId, RAZORPAY_PLATFORM_KEY_SECRET: keySecret } = process.env;
  if (!keyId || !keySecret) throw new ApiError(503, "Card payments aren't set up yet. Please pay by UPI or contact us.");

  const response = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    console.error("[billing] Razorpay", path, response.status, await response.text().catch(() => ""));
    throw new ApiError(502, "Razorpay couldn't complete this. Please try again in a moment.");
  }
  return (await response.json()) as T;
}

export function createSubscription(tier: PaidTier, org: { id: string; name: string }): Promise<RazorpaySubscription> {
  const planId = { STARTER: process.env.RAZORPAY_PLAN_STARTER, PRO: process.env.RAZORPAY_PLAN_PRO }[tier];
  if (!planId) throw new ApiError(503, "This plan can't be bought online yet. Please contact us.");
  return razorpay("/subscriptions", {
    plan_id: planId,
    total_count: 120,
    quantity: 1,
    customer_notify: 1,
    notes: { org_id: org.id, org_name: org.name, plan_tier: tier },
  });
}

export const cancelAtPeriodEnd = (subscriptionId: string): Promise<unknown> =>
  razorpay(`/subscriptions/${subscriptionId}/cancel`, { cancel_at_cycle_end: 1 });
