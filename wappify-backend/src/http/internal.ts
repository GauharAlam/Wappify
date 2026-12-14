import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import express, { Router, type NextFunction, type Request, type Response } from "express";
import { prisma } from "@wappify/db";
import { formatINR, serviceWindow, shortOrderId } from "@wappify/core";
import { orderInclude, safeEqual } from "@wappify/core/server";
import { z } from "zod";
import { draftReply } from "../assistant";
import { DeliveryError } from "../channels/types";
import { checkout, CheckoutError, closePaymentLink } from "../checkout";
import { config } from "../config";
import { log } from "../log";
import { alertStore, findThread, sendMessage } from "../messaging";
import { enqueueInbound } from "../workers/inbound";
import { confirmPayment } from "./webhooks";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const id = z.string().min(1);

async function thread(orgId: string, conversationId: string) {
  const found = await findThread(orgId, { conversationId });
  if (!found) throw new HttpError(404, "Conversation not found.");
  return found;
}

/** Server-to-server API for the dashboard. Callers have already checked who the user is. */
export function internalRoutes(wake: { inbound(): void; campaigns(): void }): Router {
  const router = Router();

  router.use((req: Request, _res: Response, next: NextFunction) => {
    const token = req.header("x-wappify-internal-token") ?? "";
    next(config.internalToken && safeEqual(token, config.internalToken) ? undefined : new HttpError(401, "Unauthorized"));
  });
  router.use(express.json({ limit: "256kb" }));

  router.post("/messages", async (req, res) => {
    const input = z
      .object({ orgId: id, conversationId: id, memberId: id, body: z.string().trim().min(1).max(4096) })
      .parse(req.body);
    const target = await thread(input.orgId, input.conversationId);
    if (!target.contact.isTest && !serviceWindow(target.contact.lastInboundAt).open) {
      throw new HttpError(409, "The 24-hour reply window has closed. Use a campaign with an approved template to reach this customer.");
    }
    res.json({ data: await sendMessage(target, input.body, { origin: "AGENT", senderMemberId: input.memberId }) });
  });

  router.post("/drafts", async (req, res) => {
    const input = z.object({ orgId: id, conversationId: id, instruction: z.string().max(300).optional() }).parse(req.body);
    res.json({ data: { draft: await draftReply(await thread(input.orgId, input.conversationId), input.instruction) } });
  });

  router.post("/checkout", async (req, res) => {
    const input = z
      .object({
        orgId: id,
        conversationId: id,
        memberId: id,
        items: z.array(z.object({ productId: id, quantity: z.number().int().min(1).max(50) })).min(1).max(20),
      })
      .parse(req.body);
    const target = await thread(input.orgId, input.conversationId);
    if (!target.contact.isTest && !serviceWindow(target.contact.lastInboundAt).open) {
      throw new HttpError(409, "The 24-hour reply window has closed, so the payment link can't be sent.");
    }
    const { message, ...order } = await checkout(input.orgId, target.contact, input.items);
    await sendMessage(target, message, { origin: "AGENT", senderMemberId: input.memberId });
    res.json({ data: order });
  });

  /** Tells the customer about a change the dashboard already saved. */
  router.post("/orders/notify", async (req, res) => {
    const input = z.object({ orgId: id, orderId: id }).parse(req.body);
    const order = await prisma.order.findFirst({ where: { id: input.orderId, orgId: input.orgId }, include: orderInclude });
    if (!order) throw new HttpError(404, "Order not found.");
    if (!order.contact.isTest && !serviceWindow(order.contact.lastInboundAt).open) {
      return void res.json({ data: { notified: false, reason: "The customer's 24-hour window has closed." } });
    }
    if (order.status === "PAID") return void res.json({ data: { notified: await confirmPayment(order) } });

    const number = `#${shortOrderId(order.id)}`;
    const body = {
      PENDING: null,
      SHIPPED: `📦 Your order ${number} is on its way.${order.trackingUrl ? `\n\nTrack it here: ${order.trackingUrl}` : ""}`,
      DELIVERED: `Your order ${number} has been delivered. Hope you love it! Reply here if anything isn't right.`,
      CANCELLED: `Your order ${number} has been cancelled. Reply here if you have any questions.`,
    }[order.status];
    if (!body) return void res.json({ data: { notified: false } });
    const target = (await findThread(order.orgId, { contactId: order.contactId }))!;
    await sendMessage(target, body, { origin: "SYSTEM" });
    res.json({ data: { notified: true } });
  });

  /** The order no longer needs paying, so its link shouldn't take money. */
  router.post("/orders/close-link", async (req, res) => {
    const input = z.object({ orgId: id, orderId: id }).parse(req.body);
    await closePaymentLink(input.orgId, input.orderId);
    res.json({ data: null });
  });

  /** A test customer writes in. Goes through the real queue, router and assistant. */
  router.post("/simulate", async (req, res) => {
    const input = z.object({ orgId: id, memberId: id, name: z.string().max(80).optional(), text: z.string().trim().min(1).max(1000) }).parse(req.body);
    await enqueueInbound(
      { From: `test-${input.memberId}`, OrgId: input.orgId, Body: input.text, ProfileName: input.name, MessageSid: `sim_${randomUUID()}` },
      "SIMULATOR",
    );
    wake.inbound();
    res.status(202).json({ data: { queued: true } });
  });

  router.post("/campaigns/wake", (_req, res) => {
    wake.campaigns();
    res.status(202).json({ data: { ok: true } });
  });

  /** A customer says they've paid by UPI, and someone has to check the bank. */
  router.post("/orders/claimed", async (req, res) => {
    const input = z.object({ orderId: id }).parse(req.body);
    const order = await prisma.order.findUnique({ where: { id: input.orderId }, include: { contact: true } });
    if (!order) throw new HttpError(404, "Order not found.");
    const amount = formatINR(Number(order.totalAmount));
    await alertStore(order.contact, `Says they paid ${amount} by UPI (UTR ${order.paymentReference}). Check your bank, then confirm it.`, `/orders?order=${order.id}`);
    res.json({ data: null });
  });

  /** Twilio media needs our credentials, so it's streamed through here. */
  router.get("/media/:messageId", async (req, res) => {
    const message = await prisma.message.findFirst({
      where: { id: req.params.messageId, orgId: String(req.query.orgId ?? "") },
      select: { mediaUrl: true },
    });
    const url = message?.mediaUrl ? new URL(message.mediaUrl) : null;
    if (!url || url.protocol !== "https:" || url.hostname !== "api.twilio.com") throw new HttpError(404, "Media not found.");
    const upstream = await fetch(url, {
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.twilio.accountSid}:${config.twilio.authToken}`).toString("base64")}`,
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!upstream.ok || !upstream.body) throw new HttpError(502, "WhatsApp no longer has this file.");
    res.type(upstream.headers.get("content-type") ?? "application/octet-stream");
    res.set("Cache-Control", "private, max-age=86400");
    Readable.fromWeb(upstream.body as never).pipe(res);
  });

  router.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(error);
    if (error instanceof z.ZodError) return void res.status(400).json({ error: error.issues[0]?.message ?? "Invalid request." });
    if (error instanceof HttpError) return void res.status(error.status).json({ error: error.message });
    if (error instanceof CheckoutError) return void res.status(409).json({ error: error.message });
    if (error instanceof DeliveryError) return void res.status(502).json({ error: error.message });
    log.error("internal", "Request failed", error);
    res.status(500).json({ error: error instanceof Error ? error.message : "Something went wrong." });
  });

  return router;
}
