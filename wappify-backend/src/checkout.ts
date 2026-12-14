import { prisma, type Contact } from "@wappify/db";
import { formatINR, shortOrderId } from "@wappify/core";
import { decryptSecret } from "@wappify/core/server";
import { config } from "./config";
import { getCart } from "./cart";
import { log } from "./log";
import { cancelPaymentLink, createPaymentLink } from "./razorpay";

export class CheckoutError extends Error {}

export interface CheckoutResult {
  orderId: string;
  shortId: string;
  total: number;
  method: "RAZORPAY" | "UPI";
  paymentUrl: string;
  items: Array<{ name: string; quantity: number; price: number }>;
  /** Ready to send on WhatsApp. */
  message: string;
}

type Line = { productId: string; quantity: number };

/** Checks out the given lines, or the customer's saved cart when none are given. */
export async function checkout(orgId: string, contact: Contact, lines?: Line[]): Promise<CheckoutResult> {
  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: orgId },
    select: { name: true, razorpayKeyId: true, razorpayKeySecret: true, upiId: true },
  });
  const keyId = org.razorpayKeyId?.trim();
  const keySecret = keyId ? decryptSecret(org.razorpayKeySecret)?.trim() : null;
  const upiId = org.upiId?.trim();
  if (!(keyId && keySecret) && !upiId) {
    throw new CheckoutError("This store hasn't set up payments yet.");
  }

  const cart = lines ? null : await getCart(orgId, contact.id);
  const wanted = lines ?? cart?.items.map((i) => ({ productId: i.productId, quantity: i.quantity })) ?? [];
  if (wanted.length === 0) throw new CheckoutError("The cart is empty.");

  const products = await prisma.product.findMany({
    where: { orgId, isActive: true, id: { in: wanted.map((l) => l.productId) } },
  });
  const items = wanted.map((line) => {
    const product = products.find((p) => p.id === line.productId);
    if (!product) throw new CheckoutError("One of these products is no longer available.");
    if (product.stock < line.quantity) {
      throw new CheckoutError(
        product.stock === 0 ? `${product.name} is out of stock.` : `Only ${product.stock} of ${product.name} left in stock.`,
      );
    }
    return { product, quantity: line.quantity, price: Number(product.price) };
  });
  const total = Math.round(items.reduce((sum, i) => sum + i.price * i.quantity, 0) * 100) / 100;

  const order = await prisma.order.create({
    data: {
      orgId,
      contactId: contact.id,
      totalAmount: total,
      items: {
        create: items.map((i) => ({ productId: i.product.id, quantity: i.quantity, priceAtTime: i.product.price })),
      },
    },
  });

  let method: CheckoutResult["method"] = "UPI";
  // WhatsApp won't make upi:// links tappable, so UPI goes through our own hosted page.
  let paymentUrl = `${config.dashboardUrl}/pay/${order.id}`;
  let razorpayOrderId: string | null = null;

  if (keyId && keySecret) {
    try {
      const link = await createPaymentLink({
        keyId,
        keySecret,
        amountInr: total,
        orderId: order.id,
        description: `${org.name} order ${shortOrderId(order.id)}`,
        customerName: contact.name,
        customerPhone: contact.waId,
      });
      method = "RAZORPAY";
      paymentUrl = link.short_url;
      razorpayOrderId = link.id;
    } catch (error) {
      // Without any way to pay, don't leave the order behind.
      if (!upiId) {
        await prisma.order.delete({ where: { id: order.id } });
        throw error;
      }
      log.warn("checkout", "Razorpay couldn't make a link, so this order is paid by UPI", error);
    }
  }

  await prisma.order.update({ where: { id: order.id }, data: { paymentMethod: method, paymentUrl, razorpayOrderId } });
  if (cart) await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });

  const summary = items.map((i) => ({ name: i.product.name, quantity: i.quantity, price: i.price }));
  return {
    orderId: order.id,
    shortId: shortOrderId(order.id),
    total,
    method,
    paymentUrl,
    items: summary,
    message: [
      `🧾 *Your order #${shortOrderId(order.id)}*`,
      "",
      ...summary.map((i) => `${i.quantity} × ${i.name}  ${formatINR(i.price * i.quantity)}`),
      "",
      `*Total: ${formatINR(total)}*`,
      "",
      method === "RAZORPAY"
        ? `Pay here (valid for 24 hours):\n${paymentUrl}`
        : `Pay with any UPI app:\n${paymentUrl}`,
    ].join("\n"),
  };
}

/**
 * For an order that was cancelled or paid some other way. Best effort: if the customer still gets to
 * pay, the webhook hands it to a person.
 */
export async function closePaymentLink(orgId: string, orderId: string): Promise<void> {
  const order = await prisma.order.findFirst({ where: { id: orderId, orgId }, include: { org: true } });
  if (!order?.razorpayOrderId || !order.org.razorpayKeyId) return;
  try {
    const keySecret = decryptSecret(order.org.razorpayKeySecret);
    if (keySecret) await cancelPaymentLink({ keyId: order.org.razorpayKeyId, keySecret, linkId: order.razorpayOrderId });
  } catch (error) {
    log.warn("payments", `Couldn't close the payment link for order ${order.id}`, error);
  }
}
