import "./env";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import twilio from "twilio";
import { prisma, type Organization } from "@wappify/db";
import { advanceOrder, settleOrder, startNumberCheck } from "@wappify/core/server";
import { splitBody } from "../src/channels/twilio";
import { modelReply, toHistory } from "../src/assistant/model";
import { createApp } from "../src/http/app";
import { applyStatus, sendMessage } from "../src/messaging";
import { startCampaignWorker } from "../src/workers/campaigns";
import { enqueueInbound, startInboundWorker } from "../src/workers/inbound";
import type { Loop } from "../src/workers/loop";

let inbound: Loop;
let campaigns: Loop;
let server: Server;
let base: string;
let org: Organization;
let sequence = 0;

async function until<T>(read: () => Promise<T | null | undefined | false>, label: string): Promise<T> {
  for (let i = 0; i < 200; i++) {
    const value = await read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const createOrg = (data: Partial<Organization> = {}) =>
  prisma.organization.create({
    data: { name: `Store ${++sequence}`, storeCode: `STORE${sequence}-X1`, upiId: "noor@upi", ...(data as object) },
  });

const addProduct = (name: string, price: number, stock: number, orgId = org.id) =>
  prisma.product.create({ data: { orgId, name, price, stock } });

const queued = (from: string) =>
  prisma.webhookEvent.count({ where: { partitionKey: from, status: { in: ["PENDING", "PROCESSING"] } } });

/** Sends one customer message and waits until the pipeline is done with it. */
async function say(waId: string, Body: string, extra: Record<string, string> = {}) {
  const From = `whatsapp:+${waId}`;
  await enqueueInbound({ From, Body, MessageSid: `SM${crypto.randomUUID()}`, ...extra });
  inbound.wake();
  await until(async () => (await queued(From)) === 0, `reply to "${Body}"`);
  return prisma.message.findFirst({
    where: { direction: "OUTBOUND", conversation: { contact: { waId } } },
    orderBy: { createdAt: "desc" },
  });
}

const join = (waId: string, store = org) => say(waId, `STORE-${store.storeCode}`);

const internal = (path: string, body: unknown, token = "test-token") =>
  fetch(`${base}/internal${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-wappify-internal-token": token },
    body: JSON.stringify(body),
  });

before(() => {
  inbound = startInboundWorker();
  campaigns = startCampaignWorker();
  server = createApp({ inbound: inbound.wake, campaigns: campaigns.wake }).listen(0);
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  await Promise.all([inbound.stop(), campaigns.stop()]);
  server.close();
  await prisma.$disconnect();
});

beforeEach(async () => {
  // Two stores always exist, so routing can't lean on the single-store shortcut.
  await prisma.cart.deleteMany();
  await prisma.organization.deleteMany({ where: { orders: { none: {} } } });
  org = await createOrg();
  await createOrg();
});

describe("a sale, start to finish", () => {
  it("routes, answers from stock, builds a cart, checks out and settles once", async () => {
    const kurta = await addProduct("Indigo Cotton Kurta", 1499, 5);
    const waId = "919000000001";

    const hello = await join(waId);
    assert.match(hello!.content, /Welcome to/);

    const price = await say(waId, "price of the indigo kurta?");
    assert.match(price!.content, /₹1,499/);
    assert.equal(price!.origin, "ASSISTANT");

    await say(waId, "add 2 kurtas");
    const bill = await say(waId, "checkout");
    assert.match(bill!.content, /₹2,998/);

    const order = await prisma.order.findFirstOrThrow({ where: { orgId: org.id } });
    assert.equal(order.paymentUrl, `https://shop.test/pay/${order.id}`);
    assert.ok(bill!.content.includes(order.paymentUrl!), "the customer gets a tappable link");
    assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: kurta.id } })).stock, 5, "unpaid orders hold no stock");

    const settled = await Promise.all(
      Array.from({ length: 5 }, () => settleOrder({ where: { id: order.id, orgId: org.id }, method: "UPI", reference: "UTR1" })),
    );
    assert.equal(settled.filter(Boolean).length, 1, "five simultaneous confirmations settle once");
    assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: kurta.id } })).stock, 3);

    await advanceOrder({ orderId: order.id, orgId: org.id, to: "CANCELLED" });
    assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: kurta.id } })).stock, 5, "cancelling a paid order restocks");
  });

  it("refuses to sell more than there is", async () => {
    await addProduct("Silk Saree", 4999, 1);
    const waId = "919000000002";
    await join(waId);
    const answer = await say(waId, "add 3 silk saree");
    assert.match(answer!.content, /Only 1 of Silk Saree/);
  });
});

describe("the queue", () => {
  it("keeps one customer's messages in order and stores a repeated webhook once", async () => {
    const waId = "919000000003";
    const From = `whatsapp:+${waId}`;
    await join(waId);
    const texts = Array.from({ length: 12 }, (_, i) => `note ${i}`);
    for (const [i, Body] of texts.entries()) {
      const message = { From, Body, MessageSid: `SMorder${i}` };
      await enqueueInbound(message);
      await enqueueInbound(message);
    }
    inbound.wake();
    await until(async () => (await queued(From)) === 0, "queue to drain");

    const stored = await prisma.message.findMany({
      where: { direction: "INBOUND", content: { startsWith: "note" }, conversation: { contact: { waId } } },
      orderBy: { createdAt: "asc" },
    });
    assert.deepEqual(stored.map((m) => m.content), texts);
  });

  it("rejects unsigned webhooks and accepts Twilio's signature", async () => {
    const url = process.env.TWILIO_WEBHOOK_URL!;
    const params = { From: "whatsapp:+919000000004", Body: "hi", MessageSid: "SMsigned" };
    const post = (signature: string) =>
      fetch(`${base}/api/webhooks/whatsapp`, {
        method: "POST",
        headers: { "x-twilio-signature": signature },
        body: new URLSearchParams(params),
      });
    assert.equal((await post("nope")).status, 401);
    assert.equal((await post(twilio.getExpectedTwilioSignature("twilio-token", url, params))).status, 200);
  });
});

describe("people and the assistant", () => {
  it("goes quiet once a person has the chat", async () => {
    const waId = "919000000005";
    await join(waId);
    await say(waId, "I want to talk to a human");
    const conversation = await prisma.conversation.findFirstOrThrow({ where: { contact: { waId } } });
    assert.equal(conversation.isEscalated, true);

    const before = await prisma.message.count({ where: { conversationId: conversation.id, direction: "OUTBOUND" } });
    await say(waId, "hello?");
    assert.equal(await prisma.message.count({ where: { conversationId: conversation.id, direction: "OUTBOUND" } }), before);
  });

  it("sends photos to a person, because the assistant can't read a payment screenshot", async () => {
    const waId = "919000000006";
    await join(waId);
    await say(waId, "", { NumMedia: "1", MediaUrl0: "https://api.twilio.com/x", MediaContentType0: "image/jpeg" });
    const conversation = await prisma.conversation.findFirstOrThrow({ where: { contact: { waId } }, include: { messages: true } });
    assert.equal(conversation.isEscalated, true);
    assert.ok(conversation.messages.some((m) => m.type === "IMAGE" && m.content === "Photo"));
  });

  it("keeps a customer waiting until a person answers, whatever else is sent", async () => {
    const waId = "919000000016";
    const waiting = () => prisma.conversation.findFirstOrThrow({ where: { contact: { waId } }, include: { contact: true } });
    await join(waId);
    assert.equal((await waiting()).awaitingReply, false, "the assistant answered");

    await say(waId, "I want to talk to a human");
    assert.equal((await waiting()).awaitingReply, true, "a hand-over note isn't an answer");

    const { contact, ...conversation } = await waiting();
    await sendMessage({ contact, conversation }, "New prints are in!", { origin: "CAMPAIGN" });
    assert.equal((await waiting()).awaitingReply, true, "nor is a campaign");

    await sendMessage({ contact, conversation }, "Hi, Asha here.", { origin: "AGENT" });
    assert.equal((await waiting()).awaitingReply, false);
    await say(waId, "hello?");
    assert.equal((await waiting()).awaitingReply, true, "they wrote again");
  });

  it("tags a customer without going silent on them", async () => {
    await addProduct("Ajrakh Dupatta", 1299, 40);
    const tag = await prisma.tag.create({ data: { orgId: org.id, name: "Wholesale" } });
    await prisma.automationRule.create({
      data: { orgId: org.id, name: "Wholesale", trigger: "KEYWORD", matchMode: "CONTAINS", keywords: ["wholesale"], action: "SET_TAG", tagId: tag.id },
    });
    const waId = "919000000013";
    await join(waId);
    const before = await prisma.message.count({ where: { orgId: org.id, direction: "OUTBOUND" } });
    await say(waId, "wholesale price of the dupatta?");
    assert.equal(await prisma.message.count({ where: { orgId: org.id, direction: "OUTBOUND" } }), before + 1);
    assert.equal(await prisma.conversationTag.count({ where: { tagId: tag.id } }), 1);
  });

  it("feeds the model alternating turns that start with the customer", () => {
    const turn = (direction: "INBOUND" | "OUTBOUND", content: string) => ({ direction, content });
    const history = toHistory([turn("OUTBOUND", "promo"), turn("INBOUND", "a"), turn("INBOUND", "b"), turn("OUTBOUND", "c")]);
    assert.deepEqual(history, [{ role: "user", content: "a\nb" }, { role: "assistant", content: "c" }]);
  });

  describe("with a model", () => {
    const realFetch = globalThis.fetch;
    afterEach(() => void (globalThis.fetch = realFetch));

    /** Answers each request to the model in turn, and records what was sent. */
    const answerWith = (...answers: object[]) => {
      const sent: Array<{ messages: Array<{ role: string; content: string }> }> = [];
      globalThis.fetch = async (_url, init) => {
        sent.push(JSON.parse(String(init?.body)));
        return Response.json(answers[sent.length - 1]);
      };
      return sent;
    };
    const says = (message: object) => ({ choices: [{ message: { role: "assistant", content: null, ...message } }], usage: { total_tokens: 10 } });
    const calls = (id: string, name: string, args: string) => ({ id, type: "function", function: { name, arguments: args } });
    const newThread = async () => {
      const contact = await prisma.contact.create({ data: { orgId: org.id, waId: `9190000${++sequence}`, lastInboundAt: new Date() } });
      return { contact, conversation: await prisma.conversation.create({ data: { orgId: org.id, contactId: contact.id } }) };
    };

    it("runs the tools it asks for in order and returns its reply", async () => {
      const kurta = await addProduct("Indigo kurta", 1299, 5);
      const sent = answerWith(
        says({ tool_calls: [calls("1", "add_to_cart", JSON.stringify({ productId: kurta.id, quantity: 2 })), calls("2", "view_cart", "")] }),
        says({ content: " Added. Total ₹2,598. " }),
      );
      assert.equal(await modelReply(await newThread(), "two kurtas", []), "Added. Total ₹2,598.");
      const results = sent[1].messages.filter((m) => m.role === "tool").map((m) => JSON.parse(m.content).total);
      assert.deepEqual(results, [2598, 2598]);
      assert.equal((await prisma.organization.findUniqueOrThrow({ where: { id: org.id } })).aiTokensUsed, 20);
    });

    it("survives broken tool arguments, and fails when the model reports an error", async () => {
      const sent = answerWith(says({ tool_calls: [calls("1", "add_to_cart", "{oops")] }), says({ content: "Which one?" }));
      assert.equal(await modelReply(await newThread(), "add it", []), "Which one?");
      assert.equal(JSON.parse(sent[1].messages.at(-1)!.content).ok, false);

      answerWith({ error: { message: "Rate limit exceeded: free-models-per-day" } });
      await assert.rejects(modelReply(await newThread(), "hi", []), /free-models-per-day/);
    });
  });
});

describe("campaigns", () => {
  const launch = async (data: object) => {
    const campaign = await prisma.campaign.create({
      data: { orgId: org.id, name: "Diwali", body: "Hi {{name}}", audience: { kind: "all" }, status: "SCHEDULED", scheduledAt: new Date(), ...data },
    });
    campaigns.wake();
    await until(
      async () => (await prisma.campaign.findUniqueOrThrow({ where: { id: campaign.id } })).status === "COMPLETED",
      "campaign to finish",
    );
    return prisma.campaignRecipient.findMany({ where: { campaignId: campaign.id }, include: { contact: true } });
  };

  const contact = (waId: string, data: object = {}) =>
    prisma.contact.create({ data: { orgId: org.id, waId, name: "Asha Rao", lastInboundAt: new Date(), ...data } });

  it("messages only people it may, and says why it skipped the rest", async () => {
    const yesterday = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await contact("919100000001");
    await contact("919100000002", { lastInboundAt: yesterday });
    await contact("919100000003", { optedOutAt: new Date() });
    await contact("test-1", { isTest: true });

    const recipients = await launch({});
    const byNumber = Object.fromEntries(recipients.map((r) => [r.contact.waId, r]));
    assert.deepEqual(Object.keys(byNumber).sort(), ["919100000001", "919100000002"]);
    assert.notEqual(byNumber["919100000001"].status, "SKIPPED");
    assert.equal(byNumber["919100000002"].status, "SKIPPED");
    assert.match(byNumber["919100000002"].reason!, /24-hour window/);

    const sent = await prisma.message.findUniqueOrThrow({ where: { id: byNumber["919100000001"].messageId! } });
    assert.equal(sent.content, "Hi Asha");
    assert.equal(sent.origin, "CAMPAIGN");
  });

  it("reaches closed windows when an approved template is attached", async () => {
    await contact("919100000004", { lastInboundAt: null });
    const [recipient] = await launch({ templateSid: "HX123" });
    assert.notEqual(recipient.status, "SKIPPED");
  });

  it("honours STOP and START", async () => {
    const waId = "919100000005";
    await join(waId);
    assert.match((await say(waId, "STOP"))!.content, /won't get offers/);
    assert.ok((await prisma.contact.findFirstOrThrow({ where: { waId } })).optedOutAt);
    await say(waId, "start");
    assert.equal((await prisma.contact.findFirstOrThrow({ where: { waId } })).optedOutAt, null);
  });
});

describe("payments", () => {
  it("won't let one store's secret settle another store's order", async () => {
    const victim = await createOrg({ razorpayWebhookSecret: "victim-secret" });
    const attacker = await createOrg({ razorpayWebhookSecret: "attacker-secret" });
    const product = await addProduct("Ring", 100, 3, victim.id);
    const buyer = await prisma.contact.create({ data: { orgId: victim.id, waId: "919200000001" } });
    const order = await prisma.order.create({
      data: {
        orgId: victim.id,
        contactId: buyer.id,
        totalAmount: 100,
        razorpayOrderId: "plink_victim",
        items: { create: { productId: product.id, quantity: 1, priceAtTime: 100 } },
      },
    });
    const post = (orgId: string, secret: string, amount: number) => {
      const body = JSON.stringify({
        event: "payment_link.paid",
        payload: { payment_link: { entity: { id: "plink_victim" } }, payment: { entity: { id: `pay_${amount}`, amount } } },
      });
      const signature = crypto.createHmac("sha256", secret).update(body).digest("hex");
      return fetch(`${base}/api/webhooks/razorpay/${orgId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-razorpay-signature": signature },
        body,
      });
    };
    const status = async () => (await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status;

    assert.equal((await post(attacker.id, "attacker-secret", 10000)).status, 200);
    assert.equal(await status(), "PENDING");
    assert.equal((await post(victim.id, "attacker-secret", 10000)).status, 400);
    assert.equal(await status(), "PENDING");
    assert.equal((await post(victim.id, "victim-secret", 100)).status, 200);
    assert.equal(await status(), "PENDING", "a short payment doesn't settle the order");
    assert.equal((await post(victim.id, "victim-secret", 10000)).status, 200);
    assert.equal(await status(), "PAID");
    // No secret configured must never mean "accept anything".
    const body = "{}";
    const open = await fetch(`${base}/api/webhooks/razorpay`, { method: "POST", headers: { "Content-Type": "application/json" }, body });
    assert.equal(open.status, 400);
  });
});

describe("money nobody expected", () => {
  it("hands a payment for a cancelled order to a person, once", async () => {
    const store = await createOrg({ razorpayWebhookSecret: "late-secret" });
    const product = await addProduct("Anklet", 250, 3, store.id);
    const buyer = await prisma.contact.create({ data: { orgId: store.id, waId: "919200000002" } });
    const chat = await prisma.conversation.create({ data: { orgId: store.id, contactId: buyer.id, status: "RESOLVED" } });
    const order = await prisma.order.create({
      data: {
        orgId: store.id,
        contactId: buyer.id,
        totalAmount: 250,
        razorpayOrderId: "plink_late",
        items: { create: { productId: product.id, quantity: 1, priceAtTime: 250 } },
      },
    });
    await advanceOrder({ orderId: order.id, orgId: store.id, to: "CANCELLED" });

    const body = JSON.stringify({
      event: "payment_link.paid",
      payload: { payment_link: { entity: { id: "plink_late" } }, payment: { entity: { id: "pay_late", amount: 25000 } } },
    });
    const signature = crypto.createHmac("sha256", "late-secret").update(body).digest("hex");
    const deliver = async () => {
      const headers = { "Content-Type": "application/json", "x-razorpay-signature": signature };
      assert.equal((await fetch(`${base}/api/webhooks/razorpay/${store.id}`, { method: "POST", headers, body })).status, 200);
      return prisma.conversation.findUniqueOrThrow({ where: { id: chat.id } });
    };

    const flagged = await deliver();
    assert.deepEqual([flagged.status, flagged.isEscalated, flagged.awaitingReply], ["OPEN", true, true]);
    assert.match(flagged.escalationReason!, /₹250.*cancelled.*pay_late/);
    assert.equal((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status, "CANCELLED");
    assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 3);

    assert.deepEqual((await deliver()).escalatedAt, flagged.escalatedAt, "a repeated webhook changes nothing");
  });
});

describe("internal API", () => {
  it("needs the token, and blocks replies after the 24-hour window", async () => {
    const waId = "919300000001";
    await join(waId);
    const conversation = await prisma.conversation.findFirstOrThrow({ where: { contact: { waId } } });
    const member = await prisma.orgMember.create({ data: { orgId: org.id, email: "a@b.c" } });
    const body = { orgId: org.id, conversationId: conversation.id, memberId: member.id, body: "Hello from Asha" };

    assert.equal((await internal("/messages", body, "wrong")).status, 401);
    const sent = await internal("/messages", body);
    assert.equal(sent.status, 200);
    assert.equal(((await sent.json()) as { data: { origin: string } }).data.origin, "AGENT");

    await prisma.contact.updateMany({ where: { waId }, data: { lastInboundAt: new Date(0) } });
    assert.equal((await internal("/messages", body)).status, 409);
  });

  it("connects a phone that messages us the store's code, once", async () => {
    const { text } = await startNumberCheck(org.id);
    const phone = "919300000002";
    const check = async (from: string) => {
      await enqueueInbound({ From: `whatsapp:+${from}`, Body: text, MessageSid: `SM${crypto.randomUUID()}` });
      inbound.wake();
      await until(async () => (await queued(`whatsapp:+${from}`)) === 0, "number check");
      return prisma.organization.findUniqueOrThrow({ where: { id: org.id } });
    };
    const connected = await check(phone);
    assert.deepEqual([connected.whatsappNumber, connected.whatsappConnected], [phone, true]);
    assert.equal(await prisma.contact.count({ where: { waId: phone } }), 0, "the owner isn't saved as a customer");
    assert.equal((await check("919300000003")).whatsappNumber, phone, "a used code does nothing");
  });

  it("runs a test chat without touching real customers", async () => {
    const response = await internal("/simulate", { orgId: org.id, memberId: "m1", name: "You", text: "hi" });
    assert.equal(response.status, 202);
    const reply = await until(
      () => prisma.message.findFirst({ where: { orgId: org.id, direction: "OUTBOUND", conversation: { contact: { waId: "test-m1" } } } }),
      "simulated reply",
    );
    assert.ok(reply.content.length > 0);
    assert.equal((await prisma.contact.findFirstOrThrow({ where: { waId: "test-m1" } })).isTest, true);
  });
});

describe("delivery", () => {
  it("never moves a receipt backwards", async () => {
    const waId = "919400000001";
    const message = (await join(waId))!;
    await applyStatus(message.id, "READ");
    await applyStatus(message.id, "DELIVERED");
    await applyStatus(message.id, "FAILED", "63016");
    assert.equal((await prisma.message.findUniqueOrThrow({ where: { id: message.id } })).status, "READ");
  });

  it("splits long messages under WhatsApp's limit without losing text", () => {
    const body = Array.from({ length: 60 }, (_, i) => `Product ${i} with a fairly long description line`).join("\n");
    const parts = splitBody(body);
    assert.ok(parts.length > 1 && parts.every((p) => p.length <= 1600));
    assert.equal(parts.join("\n"), body);
  });
});
