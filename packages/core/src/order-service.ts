import { prisma, type PaymentMethod, type Prisma } from "@wappify/db";
import { canTransition, type OrderStatusKey } from "./orders";

export const orderInclude = {
  contact: true,
  items: { include: { product: true } },
} satisfies Prisma.OrderInclude;

export type FullOrder = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export class OrderError extends Error {}

/**
 * Moves a pending order to PAID exactly once and takes the stock.
 * Returns null when another request got there first or the order is not payable, so callers can
 * treat webhook retries and double clicks as no-ops.
 */
export async function settleOrder(params: {
  where: { id?: string; razorpayOrderId?: string; orgId?: string };
  method: PaymentMethod;
  reference?: string | null;
  razorpayPaymentId?: string;
  amountPaidPaise?: number;
}): Promise<FullOrder | null> {
  const order = await prisma.order.findFirst({ where: params.where, include: { items: true } });
  if (!order || order.status !== "PENDING") return null;

  if (params.amountPaidPaise !== undefined) {
    const expected = Math.round(Number(order.totalAmount) * 100);
    if (params.amountPaidPaise < expected) {
      throw new OrderError(
        `Order ${order.id} expected ${expected} paise but received ${params.amountPaidPaise}.`,
      );
    }
  }

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.order.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: {
        status: "PAID",
        paidAt: new Date(),
        paymentMethod: params.method,
        ...(params.reference ? { paymentReference: params.reference } : {}),
        ...(params.razorpayPaymentId ? { razorpayPaymentId: params.razorpayPaymentId } : {}),
      },
    });
    if (claimed.count === 0) return null;

    // The money has arrived, so never refuse here; an oversold item just bottoms out at zero.
    for (const item of order.items) {
      await tx.$executeRaw`
        UPDATE "Product" SET "stock" = GREATEST("stock" - ${item.quantity}, 0), "updatedAt" = NOW() AT TIME ZONE 'UTC'
        WHERE "id" = ${item.productId}`;
    }
    return tx.order.findUnique({ where: { id: order.id }, include: orderInclude });
  });
}

/** Ships, delivers or cancels. Cancelling a paid order puts the stock back. */
export async function advanceOrder(params: {
  orderId: string;
  orgId: string;
  to: Exclude<OrderStatusKey, "PENDING" | "PAID">;
  trackingUrl?: string | null;
}): Promise<FullOrder> {
  const order = await prisma.order.findFirst({
    where: { id: params.orderId, orgId: params.orgId },
    include: { items: true },
  });
  if (!order) throw new OrderError("Order not found.");
  if (!canTransition(order.status, params.to)) {
    throw new OrderError(`A ${order.status.toLowerCase()} order can't be marked ${params.to.toLowerCase()}.`);
  }

  const stamp = {
    SHIPPED: { shippedAt: new Date(), ...(params.trackingUrl ? { trackingUrl: params.trackingUrl } : {}) },
    DELIVERED: { deliveredAt: new Date() },
    CANCELLED: { cancelledAt: new Date() },
  }[params.to];

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.order.updateMany({
      where: { id: order.id, status: order.status },
      data: { status: params.to, ...stamp },
    });
    if (claimed.count === 0) throw new OrderError("This order was just updated by someone else. Refresh and try again.");

    if (params.to === "CANCELLED" && order.status !== "PENDING") {
      for (const item of order.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
        });
      }
    }
    return tx.order.findUniqueOrThrow({ where: { id: order.id }, include: orderInclude });
  });
}
