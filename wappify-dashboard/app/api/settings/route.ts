import { prisma, type Prisma } from "@wappify/db";
import { encryptSecret } from "@wappify/core/server";
import { api, ApiError, MANAGERS } from "@/lib/api";
import { audit } from "@/lib/audit";
import { getSettings } from "@/lib/queries/store";
import { forgetImage } from "@/lib/images";
import { settingsSchema } from "@/lib/schemas";

export const PATCH = api({ roles: MANAGERS, body: settingsSchema }, async ({ session, body: { razorpay, hours, ...simple } }) => {
  const data: Prisma.OrganizationUpdateInput = { ...simple };
  if (hours) data.businessHoursSchedule = hours;

  if (razorpay === null) {
    Object.assign(data, { razorpayKeyId: null, razorpayKeySecret: null, razorpayWebhookSecret: null });
  } else if (razorpay) {
    const changedKey = razorpay.keyId !== session.org.razorpayKeyId;
    if (!razorpay.keySecret && (changedKey || !session.org.razorpayKeySecret)) {
      throw new ApiError(400, "Enter the secret that goes with this Razorpay key.");
    }
    data.razorpayKeyId = razorpay.keyId;
    if (razorpay.keySecret) {
      await checkRazorpay(razorpay.keyId, razorpay.keySecret);
      data.razorpayKeySecret = encryptSecret(razorpay.keySecret);
    }
    if (razorpay.webhookSecret) data.razorpayWebhookSecret = encryptSecret(razorpay.webhookSecret);
  }

  const org = await prisma.organization.update({ where: { id: session.org.id }, data });
  if (simple.logoUrl !== undefined && simple.logoUrl !== session.org.logoUrl) await forgetImage(org.id, session.org.logoUrl);
  if (razorpay !== undefined || simple.upiId !== undefined) {
    await audit(session, "UPDATE_PAYMENT_SETTINGS", "Organization", org.id, { razorpayKeyId: org.razorpayKeyId, upiId: org.upiId });
  }
  return getSettings(org);
});

/** A mistyped secret would otherwise only show up when a customer tries to pay. */
async function checkRazorpay(keyId: string, keySecret: string): Promise<void> {
  const response = await fetch("https://api.razorpay.com/v1/payments?count=1", {
    headers: { authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}` },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (response?.status === 401) throw new ApiError(400, "Razorpay didn't accept this key and secret. Please check both.");
}
