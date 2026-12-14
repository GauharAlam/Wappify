export type PlanTierKey = "STARTER" | "PRO" | "ENTERPRISE";

export interface Plan {
  tier: PlanTierKey;
  name: string;
  /** Monthly price in rupees; null means "talk to us". */
  priceInr: number | null;
  tagline: string;
  features: string[];
  /** Campaign messages per calendar month; null means no cap. */
  campaignMessagesPerMonth: number | null;
}

/** Single source for the pricing page, the billing screen and limit enforcement. */
export const PLANS: Record<PlanTierKey, Plan> = {
  STARTER: {
    tier: "STARTER",
    name: "Starter",
    priceInr: 2499,
    tagline: "For a shop starting to sell on WhatsApp.",
    features: [
      "Assistant that answers, builds carts and checks out",
      "Razorpay and UPI payments",
      "Shared team inbox",
      "Automation rules",
      "500 campaign messages a month",
    ],
    campaignMessagesPerMonth: 500,
  },
  PRO: {
    tier: "PRO",
    name: "Pro",
    priceInr: 5999,
    tagline: "For brands that run campaigns every week.",
    features: ["Everything in Starter", "No monthly campaign limit", "Priority support"],
    campaignMessagesPerMonth: null,
  },
  ENTERPRISE: {
    tier: "ENTERPRISE",
    name: "Enterprise",
    priceInr: null,
    tagline: "For high volume and custom terms.",
    features: ["Everything in Pro", "Dedicated account manager", "Assistant set-up with our team", "SLA"],
    campaignMessagesPerMonth: null,
  },
};

export interface SubscriptionFacts {
  planTier: PlanTierKey;
  status: string;
  paymentMethod?: string;
  currentPeriodEnd?: Date | string | null;
}

/**
 * A plan runs to the date it's paid up to, whatever has happened since, so cancelling or waiting for
 * a renewal to be checked never cuts anyone off early.
 */
export function isPaidUp(subscription: SubscriptionFacts | null | undefined, now = new Date()): boolean {
  if (!subscription) return false;
  const { status, paymentMethod, currentPeriodEnd } = subscription;
  if (currentPeriodEnd && new Date(currentPeriodEnd) > now) return true;
  if (status !== "ACTIVE" && status !== "AUTHENTICATED") return false;
  // Razorpay tells us when a renewal fails. Nobody does for UPI, so those plans lapse on their own.
  return paymentMethod !== "UPI" || !currentPeriodEnd;
}

/** Workspaces without a paid-up plan get Starter limits. */
export const campaignLimit = (subscription: SubscriptionFacts | null | undefined): number | null =>
  PLANS[subscription && isPaidUp(subscription) ? subscription.planTier : "STARTER"].campaignMessagesPerMonth;
