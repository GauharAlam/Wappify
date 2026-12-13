/**
 * WhatsApp utility functions for the dashboard.
 * Routes outbound WhatsApp messages and agent-initiated checkouts through the backend service.
 */

export interface BackendCheckoutResult {
  orderId: string;
  shortOrderId: string;
  totalAmount: number;
  paymentMode: "RAZORPAY" | "UPI";
  paymentUrl: string | null;
  upiId: string | null;
  message: string;
  items: { productId: string; productName: string; quantity: number; subtotal: number }[];
}

function getBackendConfig(): { baseUrl: string; internalToken: string } {
  const backendUrl = process.env.BACKEND_API_URL;
  const internalToken = process.env.BACKEND_INTERNAL_API_TOKEN;

  if (!backendUrl || !internalToken) {
    throw new Error("BACKEND_API_URL and BACKEND_INTERNAL_API_TOKEN must be configured");
  }

  return {
    baseUrl: backendUrl.replace(/\/$/, ""),
    internalToken,
  };
}

async function callBackendJson<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  const { baseUrl, internalToken } = getBackendConfig();

  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-wappify-internal-token": internalToken,
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => null)) as
    | { success?: boolean; message?: string; error?: string; data?: T }
    | null;

  if (!response.ok || (data && data.success === false)) {
    throw new Error(
      data?.message || data?.error || `Backend request failed (${response.status} ${response.statusText})`,
    );
  }

  return (data?.data ?? data) as T;
}

/**
 * Normalises a phone number: strips non-digits and any whatsapp: prefix.
 */
export const normalisePhoneNumber = (number: string): string => {
  return number.replace(/^whatsapp:/i, "").replace(/\D/g, "");
};

/**
 * Generates a shareable wa.me link for a merchant's store.
 */
export const getStoreLink = (waNumber: string, storeCode: string): string => {
  const cleaned = normalisePhoneNumber(waNumber);
  return `https://wa.me/${cleaned}?text=STORE-${storeCode}`;
};

/**
 * Sends a WhatsApp text message via the backend internal API.
 */
export async function sendWhatsAppMessage(
  orgId: string,
  to: string,
  message: string,
): Promise<void> {
  await callBackendJson<unknown>("/api/messages", { orgId, to, message });
}

/**
 * Creates an order with a Razorpay/UPI payment link and sends the checkout message on WhatsApp.
 */
export async function sendCheckoutViaBackend(params: {
  orgId: string;
  to: string;
  productId: string;
  quantity: number;
  customerName?: string;
}): Promise<BackendCheckoutResult> {
  return callBackendJson<BackendCheckoutResult>("/api/messages/checkout", params);
}
