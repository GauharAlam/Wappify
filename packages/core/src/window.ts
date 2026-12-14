/** WhatsApp only allows free-form messages within 24 hours of the customer's last message. */
export const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

export function serviceWindow(lastInboundAt: Date | string | null | undefined, now = Date.now()) {
  if (!lastInboundAt) return { open: false, closesAt: null as Date | null };
  const closesAt = new Date(new Date(lastInboundAt).getTime() + SERVICE_WINDOW_MS);
  return { open: closesAt.getTime() > now, closesAt };
}
