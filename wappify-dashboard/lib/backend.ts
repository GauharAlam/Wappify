import "server-only";
import { ApiError } from "./api";

const baseUrl = () => (process.env.BACKEND_API_URL || "http://localhost:8080").replace(/\/$/, "");

async function call(path: string, body?: unknown): Promise<Response> {
  const token = process.env.BACKEND_INTERNAL_API_TOKEN;
  if (!token) throw new Error("BACKEND_INTERNAL_API_TOKEN is not set.");

  const response = await fetch(`${baseUrl()}/internal${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "x-wappify-internal-token": token, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  }).catch((error: unknown) => {
    console.error("[backend] Unreachable", error);
    throw new ApiError(503, "The messaging service isn't responding. Please try again in a moment.");
  });

  if (!response.ok) {
    const { error } = (await response.json().catch(() => ({}))) as { error?: string };
    // A bad token is our misconfiguration, not something the person can act on.
    if (response.status === 401) throw new Error("The backend rejected BACKEND_INTERNAL_API_TOKEN.");
    throw new ApiError(response.status, error ?? "The messaging service couldn't do that.");
  }
  return response;
}

const post = async <T>(path: string, body: unknown): Promise<T> =>
  ((await (await call(path, body)).json()) as { data: T }).data;

/** Everything that talks to WhatsApp or the assistant happens in wappify-backend. */
export const backend = {
  sendMessage: (input: { orgId: string; conversationId: string; memberId: string; body: string }) =>
    post<unknown>("/messages", input),
  draft: (input: { orgId: string; conversationId: string; instruction?: string }) =>
    post<{ draft: string }>("/drafts", input),
  checkout: (input: {
    orgId: string;
    conversationId: string;
    memberId: string;
    items: { productId: string; quantity: number }[];
  }) => post<{ orderId: string; shortId: string; total: number; method: string; paymentUrl: string }>("/checkout", input),
  notifyOrder: (input: { orgId: string; orderId: string }) =>
    post<{ notified: boolean; reason?: string }>("/orders/notify", input),
  closePaymentLink: (input: { orgId: string; orderId: string }) => post<null>("/orders/close-link", input),
  simulate: (input: { orgId: string; memberId: string; name?: string; text: string }) =>
    post<{ queued: boolean }>("/simulate", input),
  wakeCampaigns: () => post<unknown>("/campaigns/wake", {}),
  orderClaimed: (orderId: string) => post<null>("/orders/claimed", { orderId }),
  media: (orgId: string, messageId: string) =>
    call(`/media/${encodeURIComponent(messageId)}?orgId=${encodeURIComponent(orgId)}`),
};
