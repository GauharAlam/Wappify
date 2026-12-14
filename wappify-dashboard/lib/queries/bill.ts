import "server-only";
import { cache } from "react";
import { prisma } from "@wappify/db";
import { shortOrderId } from "@wappify/core";

/** What a customer sees on the payment page. Anyone with the link can open it, so nothing about them is here. */
export interface PublicBill {
  id: string;
  number: string;
  store: string;
  logo: string | null;
  createdAt: string;
  timezone: string;
  lines: { name: string; quantity: number; price: number }[];
  total: number;
  state: "due" | "claimed" | "paid" | "cancelled";
  confirmedByPerson: boolean;
  reference: string | null;
  upiId: string | null;
  /** Razorpay's page, when the order is paid there. */
  razorpayUrl: string | null;
}

export const getBill = cache(async (id: string): Promise<PublicBill | null> => {
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      org: { select: { name: true, logoUrl: true, upiId: true, timezone: true } },
      items: { include: { product: { select: { name: true } } } },
    },
  });
  if (!order) return null;
  return {
    id: order.id,
    number: shortOrderId(order.id),
    store: order.org.name,
    logo: order.org.logoUrl,
    createdAt: order.createdAt.toISOString(),
    timezone: order.org.timezone,
    lines: order.items.map((item) => ({ name: item.product.name, quantity: item.quantity, price: Number(item.priceAtTime) })),
    total: Number(order.totalAmount),
    state: order.status === "CANCELLED" ? "cancelled" : order.status !== "PENDING" ? "paid" : order.paymentClaimedAt ? "claimed" : "due",
    confirmedByPerson: order.paymentMethod !== "RAZORPAY",
    reference: order.paymentReference,
    upiId: order.org.upiId,
    razorpayUrl: order.paymentMethod === "RAZORPAY" && order.paymentUrl?.startsWith("https://") ? order.paymentUrl : null,
  };
});
