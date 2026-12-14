import { prisma } from "@wappify/db";
import { advanceOrder, settleOrder } from "@wappify/core/server";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { isManager } from "@/lib/auth";
import { backend } from "@/lib/backend";
import { getOrder } from "@/lib/queries/orders";

export const GET = api({}, async ({ session, params }) => {
  const order = await getOrder(session.org.id, params.id);
  if (!order) throw new ApiError(404, "We couldn't find that order.");
  return order;
});

const trackingUrl = z
  .union([z.literal(""), z.url({ protocol: /^https?$/, error: "Enter a full tracking link, starting with https://" })])
  .optional();

const change = z.discriminatedUnion("action", [
  z.object({ action: z.literal("confirm-payment"), reference: z.string().trim().max(64).optional(), notify: z.boolean() }),
  z.object({ action: z.literal("reject-payment") }),
  z.object({ action: z.literal("ship"), trackingUrl, notify: z.boolean() }),
  z.object({ action: z.literal("deliver"), notify: z.boolean() }),
  z.object({ action: z.literal("cancel"), notify: z.boolean() }),
]);

export const PATCH = api({ body: change }, async ({ session, params, body }) => {
  const orgId = session.org.id;
  const order = await prisma.order.findFirst({ where: { id: params.id, orgId } });
  if (!order) throw new ApiError(404, "We couldn't find that order.");

  switch (body.action) {
    case "confirm-payment": {
      if (!isManager(session.member.role)) throw new ApiError(403, "Only owners and admins can confirm payments.");
      const settled = await settleOrder({
        where: { id: order.id, orgId },
        method: order.paymentMethod === "UPI" || order.paymentClaimedAt ? "UPI" : "MANUAL",
        reference: body.reference || order.paymentReference,
      });
      if (!settled) throw new ApiError(409, "This order isn't waiting for payment any more.");
      break;
    }
    case "reject-payment":
      if (!isManager(session.member.role)) throw new ApiError(403, "Only owners and admins can review payments.");
      await prisma.order.updateMany({
        where: { id: order.id, status: "PENDING" },
        data: { paymentClaimedAt: null, paymentReference: null },
      });
      break;
    case "ship":
      await advanceOrder({ orderId: order.id, orgId, to: "SHIPPED", trackingUrl: body.trackingUrl || null });
      break;
    case "deliver":
      await advanceOrder({ orderId: order.id, orgId, to: "DELIVERED" });
      break;
    case "cancel":
      await advanceOrder({ orderId: order.id, orgId, to: "CANCELLED" });
  }
  await audit(session, "UPDATE_ORDER", "Order", order.id, body);
  if (order.status === "PENDING" && order.razorpayOrderId && (body.action === "confirm-payment" || body.action === "cancel")) {
    await backend.closePaymentLink({ orgId, orderId: order.id }).catch(() => null);
  }

  // The change is saved either way; a message that couldn't go out is reported, not rolled back.
  const notice =
    "notify" in body && body.notify
      ? await backend
          .notifyOrder({ orgId, orderId: order.id })
          .catch((error: unknown) => ({ notified: false, reason: error instanceof Error ? error.message : undefined }))
      : null;
  return { order: await getOrder(orgId, order.id), notice };
});
