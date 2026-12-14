import crypto from "node:crypto";
import express, { Router, type Request } from "express";
import { rateLimit } from "express-rate-limit";
import { prisma, type MessageStatus } from "@wappify/db";
import { formatINR, shortOrderId } from "@wappify/core";
import { decryptSecret, settleOrder, OrderError, type FullOrder } from "@wappify/core/server";
import { validTwilioSignature } from "../channels/twilio";
import { config } from "../config";
import { log } from "../log";
import { applyStatus, escalate, findThread, sendMessage } from "../messaging";
import { enqueueInbound, type InboundPayload } from "../workers/inbound";

const TWILIO_STATUS: Record<string, MessageStatus> = {
  sent: "SENT",
  delivered: "DELIVERED",
  read: "READ",
  failed: "FAILED",
  undelivered: "FAILED",
};

/** Tells the customer their money arrived. A failed message must not undo a recorded payment. */
export async function confirmPayment(order: FullOrder): Promise<boolean> {
  const thread = await findThread(order.orgId, { contactId: order.contactId });
  if (!thread) return false;
  const lines = order.items.map((i) => `${i.quantity} × ${i.product.name}`);
  try {
    await sendMessage(
      thread,
      [
        `✅ *Payment received: ${formatINR(Number(order.totalAmount))}*`,
        "",
        `Order #${shortOrderId(order.id)}`,
        ...lines,
        "",
        "We'll message you here when it ships.",
      ].join("\n"),
      { origin: "SYSTEM" },
    );
    return true;
  } catch (error) {
    log.warn("payments", `Order ${order.id} is paid but the confirmation didn't send`, error);
    return false;
  }
}

function validRazorpaySignature(body: Buffer, signature: string | undefined, secret: string | null): boolean {
  if (!secret || !signature) return false;
  const expected = Buffer.from(crypto.createHmac("sha256", secret).update(body).digest("hex"));
  const received = Buffer.from(signature);
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

interface RazorpayEvent {
  event?: string;
  payload?: {
    payment_link?: { entity?: { id?: string } };
    payment?: { entity?: { id?: string; amount?: number } };
  };
}

/** Money arrived for an order that's cancelled or already paid. Only a person can sort out the refund. */
async function flagUnexpectedPayment(linkId: string, payment: { id?: string; amount?: number }, orgId?: string): Promise<void> {
  const order = await prisma.order.findFirst({ where: { razorpayOrderId: linkId, orgId } });
  if (!order) return;
  // Razorpay repeats webhooks, so only the first one about this payment counts.
  const first = await prisma.order.updateMany({
    where: { id: order.id, status: { not: "PENDING" }, razorpayPaymentId: null },
    data: { razorpayPaymentId: payment.id },
  });
  const thread = first.count > 0 ? await findThread(order.orgId, { contactId: order.contactId }) : null;
  if (!thread) return;
  const amount = formatINR(payment.amount ? payment.amount / 100 : Number(order.totalAmount));
  const state = order.status === "CANCELLED" ? "is cancelled" : "was already paid";
  await escalate(
    thread.conversation.id,
    `Paid ${amount} by Razorpay for order #${shortOrderId(order.id)}, which ${state}. Refund ${payment.id} in Razorpay.`,
  );
}

/** `orgId` scopes the lookup, so one store's secret can never settle another store's order. */
async function handleRazorpay(event: RazorpayEvent, orgId?: string): Promise<void> {
  const linkId = event.payload?.payment_link?.entity?.id;
  if (!linkId) return;

  if (event.event === "payment_link.paid") {
    const payment = event.payload?.payment?.entity;
    if (!payment?.id) return;
    const order = await settleOrder({
      where: { razorpayOrderId: linkId, orgId },
      method: "RAZORPAY",
      razorpayPaymentId: payment.id,
      reference: payment.id,
      amountPaidPaise: payment.amount,
    });
    if (order) await confirmPayment(order);
    else await flagUnexpectedPayment(linkId, payment, orgId);
  } else if (event.event === "payment_link.cancelled" || event.event === "payment_link.expired") {
    await prisma.order.updateMany({
      where: { razorpayOrderId: linkId, orgId, status: "PENDING" },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
  }
}

export function webhookRoutes(onInbound: () => void): Router {
  const router = Router();
  const form = express.urlencoded({ extended: false, limit: "256kb" });
  const limiter = rateLimit({ windowMs: 60_000, limit: 3000, standardHeaders: true, legacyHeaders: false });

  const signedByTwilio = (req: Request, query = "") =>
    validTwilioSignature(req.header("x-twilio-signature"), config.twilio.webhookUrl + query, req.body);

  router.get("/whatsapp", (_req, res) => void res.send("Wappify WhatsApp webhook is ready"));

  router.post("/whatsapp", limiter, form, async (req, res) => {
    if (!signedByTwilio(req)) {
      log.warn("webhooks", "Rejected a WhatsApp webhook with an invalid signature");
      return void res.status(401).send("Invalid signature");
    }
    const payload = req.body as InboundPayload;
    if (payload.From?.startsWith("whatsapp:")) {
      await enqueueInbound(payload);
      onInbound();
    }
    // An empty TwiML response: replies are sent through the API.
    res.type("text/xml").send("<Response></Response>");
  });

  router.post("/whatsapp/status", limiter, form, async (req, res) => {
    const messageId = typeof req.query.m === "string" ? req.query.m : "";
    const query = new URL(req.originalUrl, "http://localhost").search;
    const url = `${config.twilio.webhookUrl.replace(/\/$/, "")}/status${query}`;
    if (!validTwilioSignature(req.header("x-twilio-signature"), url, req.body)) {
      return void res.status(401).send("Invalid signature");
    }
    const status = TWILIO_STATUS[String(req.body.MessageStatus)];
    if (messageId && status) await applyStatus(messageId, status, req.body.ErrorCode || null);
    res.sendStatus(204);
  });

  // Signatures cover the raw bytes, so this must not be parsed as JSON first.
  const raw = express.raw({ type: "application/json", limit: "512kb" });
  const razorpay = async (req: Request, secret: string | null, orgId?: string): Promise<{ status: number; message: string }> => {
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!validRazorpaySignature(body, req.header("x-razorpay-signature"), secret)) {
      return { status: 400, message: "Invalid signature" };
    }
    let event: RazorpayEvent;
    try {
      event = JSON.parse(body.toString("utf8"));
    } catch {
      return { status: 400, message: "Invalid JSON" };
    }
    try {
      await handleRazorpay(event, orgId);
    } catch (error) {
      // A short payment won't fix itself on retry; everything else should be retried.
      if (!(error instanceof OrderError)) throw error;
      log.error("payments", "Razorpay payment not applied", error);
    }
    return { status: 200, message: "ok" };
  };

  router.post("/razorpay/:orgId", raw, async (req, res) => {
    const org = await prisma.organization.findUnique({
      where: { id: req.params.orgId },
      select: { razorpayWebhookSecret: true },
    });
    const result = await razorpay(req, decryptSecret(org?.razorpayWebhookSecret), req.params.orgId);
    res.status(result.status).json({ message: result.message });
  });

  // Kept for installations that already point Razorpay here with the platform-wide secret.
  router.post("/razorpay", raw, async (req, res) => {
    const result = await razorpay(req, config.razorpayWebhookSecret || null);
    res.status(result.status).json({ message: result.message });
  });

  return router;
}
