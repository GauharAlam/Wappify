import { prisma } from "../lib/prisma";
import { decryptSecret } from "../lib/crypto";
import { createPaymentLink } from "./razorpay.service";
import { generateUpiPaymentLink } from "./upi.service";
import {
  createOrderFromCart,
  createPendingOrder,
  findOrCreateContact,
  updateOrderWithRazorpayLink,
} from "./order.service";
import { sendTextMessage } from "./whatsapp.service";
import { logMessage } from "./chatLog.service";

export interface PaymentConfig {
  mode: "razorpay" | "upi" | "none";
  razorpayKeyId?: string;
  razorpayKeySecret?: string;
  upiId?: string;
  merchantName: string;
}

export const getPaymentConfig = async (orgId: string): Promise<PaymentConfig> => {
  if (!orgId) return { mode: "none", merchantName: "Our Store" };

  const merchant = await prisma.organization.findUnique({
    where: { id: orgId },
    select: {
      name: true,
      razorpayKeyId: true,
      razorpayKeySecret: true,
      upiId: true,
    },
  });

  if (!merchant) return { mode: "none", merchantName: "Our Store" };

  const decryptedSecret = decryptSecret(merchant.razorpayKeySecret);
  if (merchant.razorpayKeyId?.trim() && decryptedSecret?.trim()) {
    return {
      mode: "razorpay",
      razorpayKeyId: merchant.razorpayKeyId.trim(),
      razorpayKeySecret: decryptedSecret.trim(),
      merchantName: merchant.name,
    };
  }

  if (merchant.upiId?.trim()) {
    return {
      mode: "upi",
      upiId: merchant.upiId.trim(),
      merchantName: merchant.name,
    };
  }

  return { mode: "none", merchantName: merchant.name };
};

export interface CheckoutResult {
  orderId: string;
  shortOrderId: string;
  totalAmount: number;
  paymentMode: "razorpay" | "upi";
  paymentUrl: string;
  upiId?: string;
  message: string;
  items: Array<{ name: string; quantity: number; priceAtTime: number }>;
}

async function generateLinkForOrder(params: {
  orgId: string;
  from: string;
  customerName?: string;
  orderId: string;
  totalAmount: number;
  items: Array<{ name: string; quantity: number; priceAtTime: number }>;
  paymentConfig: PaymentConfig;
}): Promise<CheckoutResult> {
  const { orgId, from, customerName, orderId, totalAmount, items, paymentConfig } = params;
  const shortOrderId = orderId.slice(0, 8).toUpperCase();
  const itemLines = items
    .map((i) => `  • ${i.quantity}x ${i.name} — ₹${i.priceAtTime * i.quantity}`)
    .join("\n");

  const summaryTitle =
    items.length === 1 ? items[0].name : `${items.length} items (#${shortOrderId})`;

  if (paymentConfig.mode === "razorpay") {
    const paymentLink = await createPaymentLink({
      amountInRupees: totalAmount,
      orderId,
      customerPhone: from,
      customerName,
      description: `${paymentConfig.merchantName} — ${summaryTitle}`,
      keyId: paymentConfig.razorpayKeyId,
      keySecret: paymentConfig.razorpayKeySecret,
    });

    await updateOrderWithRazorpayLink(orderId, paymentLink.id);

    const message = [
      `🛒 *Order Summary*`,
      ``,
      itemLines,
      ``,
      `💰 Total    : *₹${totalAmount}*`,
      `📋 Order ID : #${shortOrderId}`,
      ``,
      `✅ *Payment link ready hai!* Neeche tap karein:`,
      ``,
      `👉 ${paymentLink.short_url}`,
      ``,
      `⏳ Yeh link *24 ghante* mein expire ho jayega.`,
      `Payment hone ke baad aapko confirmation message milega. 🎉`,
    ].join("\n");

    return {
      orderId,
      shortOrderId,
      totalAmount,
      paymentMode: "razorpay",
      paymentUrl: paymentLink.short_url,
      message,
      items,
    };
  }

  const upiLink = generateUpiPaymentLink({
    upiId: paymentConfig.upiId!,
    merchantName: paymentConfig.merchantName,
    amountInRupees: totalAmount,
    orderId,
    productName: summaryTitle,
  });

  const message = [
    `🛒 *Order Summary*`,
    ``,
    itemLines,
    ``,
    `💰 Total    : *₹${totalAmount}*`,
    `📋 Order ID : #${shortOrderId}`,
    ``,
    `💳 *UPI se pay karein:*`,
    `📲 UPI ID: *${paymentConfig.upiId}*`,
    ``,
    `👉 *GPay / PhonePe / Paytm* se pay karein:`,
    `${upiLink.deepLink}`,
    ``,
    `✅ Payment ke baad apna *UTR number / screenshot* yahan bhejein confirmation ke liye.`,
  ].join("\n");

  return {
    orderId,
    shortOrderId,
    totalAmount,
    paymentMode: "upi",
    paymentUrl: upiLink.deepLink,
    upiId: paymentConfig.upiId,
    message,
    items,
  };
}

export async function checkoutProductDirect(params: {
  orgId: string;
  to: string;
  productId: string;
  quantity?: number;
  customerName?: string;
  sendMessage?: boolean;
}): Promise<CheckoutResult> {
  const { orgId, to, productId, quantity = 1, customerName, sendMessage = true } = params;

  const product = await prisma.product.findFirst({
    where: { id: productId, orgId, isActive: true },
  });

  if (!product) {
    throw new Error("Product not found.");
  }
  if (product.stock < quantity) {
    throw new Error(`Only ${product.stock} unit(s) available for ${product.name}.`);
  }

  const paymentConfig = await getPaymentConfig(orgId);
  if (paymentConfig.mode === "none") {
    throw new Error("Payment method (Razorpay or UPI) is not configured for this store.");
  }

  const contact = await findOrCreateContact(orgId, to, customerName);
  const order = await createPendingOrder({
    orgId,
    contactId: contact.id,
    productId: product.id,
    quantity,
    pricePerUnit: Number(product.price),
  });

  const result = await generateLinkForOrder({
    orgId,
    from: to,
    customerName,
    orderId: order.id,
    totalAmount: Number(order.totalAmount),
    items: [{ name: product.name, quantity, priceAtTime: Number(product.price) }],
    paymentConfig,
  });

  if (sendMessage) {
    await sendTextMessage(orgId, to, result.message);
    await logMessage(orgId, to, "bot", result.message, customerName);
  }

  return result;
}

export async function checkoutCartForCustomer(params: {
  orgId: string;
  to: string;
  customerName?: string;
}): Promise<CheckoutResult> {
  const { orgId, to, customerName } = params;

  const paymentConfig = await getPaymentConfig(orgId);
  if (paymentConfig.mode === "none") {
    throw new Error("Payment method (Razorpay or UPI) is not configured for this store.");
  }

  const order = await createOrderFromCart(orgId, to);
  if (!order) {
    throw new Error("Your cart is empty.");
  }

  return generateLinkForOrder({
    orgId,
    from: to,
    customerName,
    orderId: order.id,
    totalAmount: Number(order.totalAmount),
    items: order.items.map((item) => ({
      name: item.product.name,
      quantity: item.quantity,
      priceAtTime: Number(item.priceAtTime),
    })),
    paymentConfig,
  });
}
