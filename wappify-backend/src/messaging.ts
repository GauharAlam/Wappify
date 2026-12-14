import { prisma, type Contact, type Conversation, type Message, type MessageOrigin, type MessageStatus, type MessageType } from "@wappify/db";
import { displayPhone } from "@wappify/core";
import { config, useSimulator } from "./config";
import { log } from "./log";
import { setSimulatedStatusHandler, simulatorTransport } from "./channels/simulator";
import { twilioTransport } from "./channels/twilio";
import { DeliveryError, explainError } from "./channels/types";

export interface InboundMessage {
  orgId: string;
  waId: string;
  providerId: string | null;
  name?: string;
  text: string;
  media?: { url: string; contentType: string } | null;
  isTest?: boolean;
}

export interface Thread {
  contact: Contact;
  conversation: Conversation;
}

const preview = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 120);

const MEDIA_TYPES: Array<[RegExp, MessageType, string]> = [
  [/^image\/webp/, "STICKER", "Sticker"],
  [/^image\//, "IMAGE", "Photo"],
  [/^video\//, "VIDEO", "Video"],
  [/^audio\//, "AUDIO", "Voice message"],
  [/./, "DOCUMENT", "Document"],
];

/** Stores a customer message once, however many times the webhook is retried. */
export async function recordInbound(input: InboundMessage): Promise<Thread & { message: Message; isFirst: boolean }> {
  const { orgId, waId } = input;
  const now = new Date();

  const contact = await prisma.contact.upsert({
    where: { orgId_waId: { orgId, waId } },
    update: { lastInboundAt: now },
    create: { orgId, waId, name: input.name ?? null, lastInboundAt: now, isTest: input.isTest ?? false },
  });
  // WhatsApp profile names fill a blank, but never overwrite a name the team typed.
  if (!contact.name && input.name) {
    await prisma.contact.update({ where: { id: contact.id }, data: { name: input.name } });
    contact.name = input.name;
  }

  let conversation = await prisma.conversation.upsert({
    where: { orgId_contactId: { orgId, contactId: contact.id } },
    update: {},
    create: { orgId, contactId: contact.id },
  });

  if (input.providerId) {
    const existing = await prisma.message.findUnique({
      where: { orgId_whatsappMessageId: { orgId, whatsappMessageId: input.providerId } },
    });
    if (existing) return { contact, conversation, message: existing, isFirst: false };
  }

  const [, type, label] = input.media
    ? MEDIA_TYPES.find(([pattern]) => pattern.test(input.media!.contentType))!
    : [null, "TEXT" as MessageType, ""];
  const content = input.text.trim() || label;
  const isFirst = (await prisma.message.count({ where: { conversationId: conversation.id, direction: "INBOUND" } })) === 0;

  const message = await prisma.message.create({
    data: {
      orgId,
      conversationId: conversation.id,
      direction: "INBOUND",
      origin: "CUSTOMER",
      status: "DELIVERED",
      type,
      content,
      mediaUrl: input.media?.url ?? null,
      whatsappMessageId: input.providerId,
    },
  });

  const reopened = conversation.status === "RESOLVED" || conversation.status === "CLOSED";
  conversation = await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      lastMessageAt: message.createdAt,
      lastMessagePreview: preview(content),
      unreadCount: { increment: 1 },
      awaitingReply: true,
      ...(reopened ? { status: conversation.assignedToId ? "ASSIGNED" : "OPEN" } : {}),
    },
  });

  return { contact, conversation, message, isFirst };
}

export interface SendOptions {
  origin: Exclude<MessageOrigin, "CUSTOMER">;
  senderMemberId?: string;
  templateSid?: string | null;
  templateVariables?: Record<string, string>;
}

/**
 * The only way a message leaves Wappify. Writes the row first, so a failed send is visible in the
 * inbox instead of vanishing.
 */
export async function sendMessage(thread: Thread, body: string, options: SendOptions): Promise<Message> {
  const { contact, conversation } = thread;
  const message = await prisma.message.create({
    data: {
      orgId: contact.orgId,
      conversationId: conversation.id,
      direction: "OUTBOUND",
      origin: options.origin,
      status: "QUEUED",
      content: body,
      senderMemberId: options.senderMemberId ?? null,
    },
  });

  const transport = contact.isTest || useSimulator ? simulatorTransport : twilioTransport;
  try {
    const { providerId } = await transport.send({
      messageId: message.id,
      to: contact.waId,
      body,
      templateSid: options.templateSid,
      templateVariables: options.templateVariables,
    });
    // A delivery receipt can beat us here, so only move QUEUED forward.
    await prisma.message.update({ where: { id: message.id }, data: { whatsappMessageId: providerId } });
    await prisma.message.updateMany({ where: { id: message.id, status: "QUEUED" }, data: { status: "SENT" } });
    await Promise.all([
      prisma.conversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: message.createdAt, lastMessagePreview: preview(body) },
      }),
      markAnswered(conversation.id, options.origin),
      contact.isTest
        ? null
        : prisma.organization.update({ where: { id: contact.orgId }, data: { messagesSent: { increment: 1 } } }),
    ]);
    return prisma.message.findUniqueOrThrow({ where: { id: message.id } });
  } catch (error) {
    const code = error instanceof DeliveryError ? error.code : null;
    await prisma.message.update({ where: { id: message.id }, data: { status: "FAILED", errorCode: code } });
    log.warn("messaging", `Message ${message.id} failed`, error);
    throw error;
  }
}

/** Once a person has the chat only a person can answer it, so a hand-over note leaves them waiting. */
async function markAnswered(conversationId: string, origin: MessageOrigin): Promise<void> {
  if (origin === "SYSTEM" || origin === "CAMPAIGN") return;
  await prisma.conversation.updateMany({
    where: { id: conversationId, ...(origin === "AGENT" ? {} : { isEscalated: false }) },
    data: { awaitingReply: false },
  });
}

const RANK: Record<MessageStatus, number> = { QUEUED: 0, SENT: 1, DELIVERED: 2, READ: 3, FAILED: 4 };

/** Receipts arrive out of order, so a message only ever moves forward. */
export async function applyStatus(messageId: string, status: MessageStatus, errorCode?: string | null): Promise<void> {
  const earlier = (Object.keys(RANK) as MessageStatus[]).filter((s) => RANK[s] < RANK[status]);
  const from = status === "FAILED" ? earlier.filter((s) => s !== "READ" && s !== "DELIVERED") : earlier;
  const updated = await prisma.message.updateMany({
    where: { id: messageId, status: { in: from } },
    data: { status, errorCode: errorCode ?? null },
  });
  if (updated.count === 0 || status === "QUEUED") return;
  await Promise.all([
    prisma.campaignRecipient.updateMany({
      where: { messageId },
      data: { status, ...(status === "FAILED" ? { reason: explainError(errorCode) } : {}) },
    }),
    // Open dashboards watch `updatedAt` to know when to refresh.
    prisma.conversation.updateMany({ where: { messages: { some: { id: messageId } } }, data: { updatedAt: new Date() } }),
  ]);
}

setSimulatedStatusHandler((id, status) => applyStatus(id, status));

export async function findThread(orgId: string, where: { conversationId: string } | { contactId: string }): Promise<Thread | null> {
  if ("conversationId" in where) {
    const found = await prisma.conversation.findFirst({
      where: { id: where.conversationId, orgId },
      include: { contact: true },
    });
    return found ? { contact: found.contact, conversation: found } : null;
  }
  const contact = await prisma.contact.findFirst({ where: { id: where.contactId, orgId } });
  if (!contact) return null;
  const conversation = await prisma.conversation.upsert({
    where: { orgId_contactId: { orgId, contactId: contact.id } },
    update: {},
    create: { orgId, contactId: contact.id },
  });
  return { contact, conversation };
}

/** Hands the chat to a person; the assistant stays quiet until someone hands it back. */
export async function escalate(conversationId: string, reason: string): Promise<void> {
  // Something can go wrong long after a chat was marked as done.
  await prisma.conversation.updateMany({
    where: { id: conversationId, status: { in: ["RESOLVED", "CLOSED"] } },
    data: { status: "OPEN" },
  });
  const { contact } = await prisma.conversation.update({
    where: { id: conversationId },
    data: { isEscalated: true, escalatedAt: new Date(), escalationReason: reason.slice(0, 300), awaitingReply: true },
    select: { contact: true },
  });
  await alertStore(contact, reason, `/inbox?chat=${conversationId}`);
}

/** For messages that belong to no conversation. */
export const sendDirect = (to: string, body: string, template?: { sid: string; variables: Record<string, string> }) =>
  (useSimulator ? simulatorTransport : twilioTransport).send({
    messageId: "direct",
    to,
    body,
    templateSid: template?.sid || null,
    templateVariables: template?.variables,
  });

/** Best effort: the dashboard shows the same thing, so a failed alert must not fail the job. */
export async function alertStore(contact: Contact, what: string, path: string): Promise<void> {
  if (contact.isTest) return;
  const org = await prisma.organization.findUnique({
    where: { id: contact.orgId },
    select: { whatsappNumber: true, whatsappConnected: true },
  });
  if (!org?.whatsappNumber || !org.whatsappConnected) return;

  const who = contact.name ?? displayPhone(contact.waId);
  const link = `${config.dashboardUrl}${path}`;
  await sendDirect(org.whatsappNumber, `*${who}* needs you.\n${what}\n\n${link}`, {
    sid: config.twilio.alertTemplateSid,
    variables: { "1": who, "2": what, "3": link },
  }).catch((error) => log.warn("messaging", "Could not alert the store", error));
}
