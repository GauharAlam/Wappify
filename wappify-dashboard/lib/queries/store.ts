import "server-only";
import { prisma, type Organization } from "@wappify/db";
import { isPaidUp, storeLink, type BusinessHours, type PlanTierKey } from "@wappify/core";
import { decryptSecret } from "@wappify/core/server";

export const platformNumber = () => (process.env.PLATFORM_WHATSAPP_NUMBER || "").replace(/\D/g, "");

/** Null until the platform's WhatsApp number is configured. */
export const orgStoreLink = (org: Pick<Organization, "storeCode">): string | null =>
  platformNumber() ? storeLink(platformNumber(), org.storeCode) : null;

export interface StoreSettings {
  name: string;
  storeCode: string;
  logoUrl: string | null;
  timezone: string;
  aiContext: string | null;
  alertNumber: string | null;
  alertNumberVerified: boolean;
  storeLink: string | null;
  platformNumber: string;
  upiId: string | null;
  razorpay: { keyId: string | null; hasSecret: boolean; hasWebhookSecret: boolean; webhookUrl: string };
  hours: BusinessHours | null;
}

export function getSettings(org: Organization): StoreSettings {
  const backendUrl = (process.env.BACKEND_PUBLIC_URL || process.env.BACKEND_API_URL || "http://localhost:8080").replace(/\/$/, "");
  return {
    name: org.name,
    storeCode: org.storeCode,
    logoUrl: org.logoUrl,
    timezone: org.timezone,
    aiContext: org.aiContext,
    alertNumber: org.whatsappNumber,
    alertNumberVerified: org.whatsappConnected,
    storeLink: orgStoreLink(org),
    platformNumber: platformNumber(),
    upiId: org.upiId,
    razorpay: {
      keyId: org.razorpayKeyId,
      hasSecret: Boolean(org.razorpayKeySecret),
      hasWebhookSecret: Boolean(org.razorpayWebhookSecret),
      webhookUrl: `${backendUrl}/api/webhooks/razorpay/${org.id}`,
    },
    hours: org.businessHoursSchedule as BusinessHours | null,
  };
}

/** Whether customers can pay, without trusting that a stored secret is still readable. */
export function canTakePayments(org: Organization): boolean {
  if (org.upiId?.trim()) return true;
  if (!org.razorpayKeyId || !org.razorpayKeySecret) return false;
  try {
    return Boolean(decryptSecret(org.razorpayKeySecret));
  } catch {
    return false;
  }
}

export interface SetupStep {
  key: "products" | "payments" | "assistant" | "test" | "alerts";
  done: boolean;
}

export async function getSetup(org: Organization): Promise<SetupStep[]> {
  const [products, tested] = await Promise.all([
    prisma.product.count({ where: { orgId: org.id, isActive: true } }),
    prisma.message.count({ where: { orgId: org.id, conversation: { contact: { isTest: true } } }, take: 1 }),
  ]);
  return [
    { key: "products", done: products > 0 },
    { key: "payments", done: canTakePayments(org) },
    { key: "assistant", done: Boolean(org.aiContext?.trim()) },
    { key: "test", done: tested > 0 },
    { key: "alerts", done: org.whatsappConnected },
  ];
}

export interface Billing {
  subscription: {
    tier: PlanTierKey;
    /** Paid for and usable right now. */
    live: boolean;
    /** Chosen, but the payment isn't confirmed yet. */
    requested: PlanTierKey | null;
    status: string;
    method: string;
    reference: string | null;
    renewsAt: string | null;
    cancelledAt: string | null;
  } | null;
  /** Where the platform receives UPI subscription payments, if it accepts them. */
  platformUpiId: string | null;
  cardsEnabled: boolean;
}

export async function getBilling(orgId: string): Promise<Billing> {
  const [subscription, settings] = await Promise.all([
    prisma.subscription.findUnique({ where: { orgId } }),
    prisma.platformSettings.findUnique({ where: { id: "global" } }),
  ]);
  return {
    subscription: subscription && {
      tier: subscription.planTier,
      live: isPaidUp(subscription),
      requested: subscription.requestedTier,
      status: subscription.status,
      method: subscription.paymentMethod,
      reference: subscription.upiTransactionRef,
      renewsAt: subscription.currentPeriodEnd?.toISOString() ?? null,
      cancelledAt: subscription.cancelledAt?.toISOString() ?? null,
    },
    platformUpiId: settings?.adminUpiId ?? null,
    cardsEnabled: Boolean(process.env.RAZORPAY_PLATFORM_KEY_ID && process.env.RAZORPAY_PLATFORM_KEY_SECRET),
  };
}
