import "server-only";
import { prisma, type OrderStatus, type PaymentMethod, type Prisma } from "@wappify/db";
import { displayPhone, shortOrderId } from "@wappify/core";
import { contactName } from "./people";

export type OrderView = "all" | "to-confirm" | "to-ship" | "shipped" | "unpaid" | "delivered" | "cancelled";

export interface OrderRow {
  id: string;
  number: string;
  status: OrderStatus;
  total: number;
  customer: { id: string; name: string; phone: string; conversationId: string | null };
  items: { name: string; image: string | null; quantity: number; price: number }[];
  paymentMethod: PaymentMethod | null;
  paymentReference: string | null;
  razorpayPaymentId: string | null;
  paymentUrl: string | null;
  trackingUrl: string | null;
  createdAt: string;
  claimedAt: string | null;
  paidAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
}

const views: Record<OrderView, Prisma.OrderWhereInput> = {
  all: {},
  "to-confirm": { status: "PENDING", paymentClaimedAt: { not: null } },
  "to-ship": { status: "PAID" },
  shipped: { status: "SHIPPED" },
  unpaid: { status: "PENDING", paymentClaimedAt: null },
  delivered: { status: "DELIVERED" },
  cancelled: { status: "CANCELLED" },
};

const rowInclude = {
  contact: { include: { conversations: { select: { id: true }, take: 1 } } },
  items: { include: { product: { select: { name: true, imageUrl: true } } } },
} satisfies Prisma.OrderInclude;

const iso = (date: Date | null) => date?.toISOString() ?? null;

export const toOrderRow = (order: Prisma.OrderGetPayload<{ include: typeof rowInclude }>): OrderRow => ({
  id: order.id,
  number: shortOrderId(order.id),
  status: order.status,
  total: Number(order.totalAmount),
  customer: {
    id: order.contact.id,
    name: contactName(order.contact),
    phone: displayPhone(order.contact.waId),
    conversationId: order.contact.conversations[0]?.id ?? null,
  },
  items: order.items.map((item) => ({
    name: item.product.name,
    image: item.product.imageUrl,
    quantity: item.quantity,
    price: Number(item.priceAtTime),
  })),
  paymentMethod: order.paymentMethod,
  paymentReference: order.paymentReference,
  razorpayPaymentId: order.razorpayPaymentId,
  paymentUrl: order.paymentUrl,
  trackingUrl: order.trackingUrl,
  createdAt: order.createdAt.toISOString(),
  claimedAt: iso(order.paymentClaimedAt),
  paidAt: iso(order.paidAt),
  shippedAt: iso(order.shippedAt),
  deliveredAt: iso(order.deliveredAt),
  cancelledAt: iso(order.cancelledAt),
});

export interface OrderList {
  orders: OrderRow[];
  counts: Record<OrderView, number>;
  hasMore: boolean;
}

export async function listOrders(
  orgId: string,
  options: { view: OrderView; search?: string; take?: number; contactId?: string },
): Promise<OrderList> {
  const take = Math.min(options.take ?? 50, 500);
  const base: Prisma.OrderWhereInput = {
    orgId,
    contact: { isTest: false },
    ...(options.contactId ? { contactId: options.contactId } : {}),
  };
  const text = options.search?.replace(/^#/, "").trim();
  const search: Prisma.OrderWhereInput = text
    ? {
        OR: [
          { id: { startsWith: text.toLowerCase() } },
          { contact: { name: { contains: text, mode: "insensitive" } } },
          ...(/\d{4,}/.test(text) ? [{ contact: { waId: { contains: text.replace(/\D/g, "") } } }] : []),
          { paymentReference: { contains: text, mode: "insensitive" } },
          { razorpayPaymentId: text },
        ],
      }
    : {};

  const [rows, ...totals] = await Promise.all([
    prisma.order.findMany({
      where: { AND: [base, text ? search : views[options.view]] },
      include: rowInclude,
      orderBy: { createdAt: "desc" },
      take: take + 1,
    }),
    ...Object.values(views).map((view) => prisma.order.count({ where: { AND: [base, view] } })),
  ]);
  return {
    orders: rows.slice(0, take).map(toOrderRow),
    hasMore: rows.length > take,
    counts: Object.fromEntries(Object.keys(views).map((view, i) => [view, totals[i]])) as Record<OrderView, number>,
  };
}

export async function getOrder(orgId: string, id: string): Promise<OrderRow | null> {
  const order = await prisma.order.findFirst({ where: { id, orgId }, include: rowInclude });
  return order && toOrderRow(order);
}
