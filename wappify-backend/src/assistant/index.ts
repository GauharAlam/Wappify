import { prisma } from "@wappify/db";
import { formatINR, shortOrderId } from "@wappify/core";
import { config, useOfflineAssistant } from "../config";
import { log } from "../log";
import type { Thread } from "../messaging";
import { gemini, geminiReply, noThinking } from "./gemini";
import { offlineReply } from "./offline";
import { searchProducts } from "./tools";

const HISTORY_TURNS = 14;

/**
 * Returns null when no reply could be produced, so the caller can bring in a person rather than
 * send the customer an error. History comes from the database and so includes what teammates said.
 */
export async function assistantReply(thread: Thread, text: string, currentMessageId: string): Promise<string | null> {
  if (useOfflineAssistant) return offlineReply(thread, text);

  const recent = await prisma.message.findMany({
    where: {
      conversationId: thread.conversation.id,
      id: { not: currentMessageId },
      status: { not: "FAILED" },
    },
    orderBy: { createdAt: "desc" },
    take: HISTORY_TURNS,
    select: { direction: true, content: true },
  });

  try {
    return await geminiReply(thread, text, recent.reverse());
  } catch (error) {
    log.error("assistant", "Gemini failed", error);
    return null;
  }
}

/** Suggests a reply for a teammate to edit and send. */
export async function draftReply(thread: Thread, instruction?: string): Promise<string> {
  const { orgId, id: contactId } = thread.contact;
  const [org, messages, orders] = await Promise.all([
    prisma.organization.findUniqueOrThrow({ where: { id: orgId }, select: { name: true, aiContext: true } }),
    prisma.message.findMany({ where: { conversationId: thread.conversation.id }, orderBy: { createdAt: "desc" }, take: 15 }),
    prisma.order.findMany({ where: { orgId, contactId }, orderBy: { createdAt: "desc" }, take: 3 }),
  ]);
  const lastQuestion = messages.find((m) => m.direction === "INBOUND")?.content ?? "";
  const products = await searchProducts(orgId, lastQuestion, 8);
  const firstName = thread.contact.name?.split(/\s+/)[0];

  if (useOfflineAssistant) {
    const greeting = firstName ? `Hi ${firstName}, ` : "Hi, ";
    if (orders[0] && /order|deliver|track|refund|late|damaged/i.test(lastQuestion)) {
      return `${greeting}thanks for your patience. I've pulled up order #${shortOrderId(orders[0].id)} (${orders[0].status.toLowerCase()}) and I'm checking on it now. I'll update you here within the hour.`;
    }
    if (products[0] && lastQuestion) {
      return `${greeting}yes, ${products[0].name} is available at ${formatINR(Number(products[0].price))}. Shall I send you the payment link?`;
    }
    return `${greeting}thanks for writing in. How can I help?`;
  }

  const transcript = [...messages]
    .reverse()
    .map((m) => `${m.direction === "INBOUND" ? "Customer" : m.origin === "AGENT" ? "Teammate" : "Assistant"}: ${m.content}`)
    .join("\n");

  const response = await gemini().models.generateContent({
    model: config.geminiModel,
    contents: [
      `Products:\n${products.map((p) => `- ${p.name}: ${formatINR(Number(p.price))}, ${p.stock} in stock`).join("\n") || "none"}`,
      `Recent orders:\n${orders.map((o) => `- #${shortOrderId(o.id)}: ${o.status}, ${formatINR(Number(o.totalAmount))}`).join("\n") || "none"}`,
      `Conversation:\n${transcript || "(no messages yet)"}`,
      instruction ? `The teammate wants the reply to: ${instruction}` : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
    config: {
      ...noThinking,
      systemInstruction: `Draft the next WhatsApp reply from a teammate at "${org.name}" to ${firstName ?? "the customer"}.
Return only the message text. 1 to 4 short sentences, warm and specific, in the customer's language.
Never invent prices, stock, discounts, links or delivery dates.${org.aiContext ? `\n\nFrom the store owner:\n${org.aiContext}` : ""}`,
    },
  });
  const draft = response.text?.trim();
  if (!draft) throw new Error("The assistant didn't return a draft. Try again.");
  return draft;
}
