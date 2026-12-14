import { config } from "./config";
import { errorMessage } from "./log";

const LINK_LIFETIME_SECONDS = 24 * 60 * 60;

export interface PaymentLink {
  id: string;
  short_url: string;
}

const authorization = (keyId: string, keySecret: string) => `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;

export async function createPaymentLink(params: {
  keyId: string;
  keySecret: string;
  amountInr: number;
  orderId: string;
  description: string;
  customerName?: string | null;
  customerPhone: string;
}): Promise<PaymentLink> {
  let response: Response;
  try {
    response = await fetch("https://api.razorpay.com/v1/payment_links", {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers: {
        "Content-Type": "application/json",
        Authorization: authorization(params.keyId, params.keySecret),
      },
      body: JSON.stringify({
        amount: Math.round(params.amountInr * 100),
        currency: "INR",
        description: params.description.slice(0, 2048),
        reference_id: params.orderId,
        customer: { name: params.customerName || "Customer", contact: `+${params.customerPhone}` },
        notify: { sms: false, email: false },
        reminder_enable: false,
        expire_by: Math.floor(Date.now() / 1000) + LINK_LIFETIME_SECONDS,
        callback_url: `${config.dashboardUrl}/pay/${params.orderId}`,
        callback_method: "get",
      }),
    });
  } catch (error) {
    throw new Error(`Couldn't reach Razorpay: ${errorMessage(error)}`);
  }

  const data = (await response.json().catch(() => null)) as (PaymentLink & { error?: { description?: string } }) | null;
  if (!response.ok || !data?.id) {
    throw new Error(`Razorpay rejected the payment link: ${data?.error?.description ?? response.statusText}`);
  }
  return data;
}

/** Stops a link from being paid. Razorpay refuses if it's already paid, cancelled or expired. */
export async function cancelPaymentLink(params: { keyId: string; keySecret: string; linkId: string }): Promise<void> {
  const response = await fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(params.linkId)}/cancel`, {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: { Authorization: authorization(params.keyId, params.keySecret) },
  });
  if (!response.ok) throw new Error(`Razorpay answered ${response.status}`);
}
