import { prisma, type AutomationRule, type Organization } from "@wappify/db";
import { formatINR, isWithinBusinessHours, optOutIntent, planRules, type BusinessHours } from "@wappify/core";
import { assistantReply } from "./assistant";
import { searchProducts } from "./assistant/tools";
import { checkout } from "./checkout";
import { log } from "./log";
import { escalate, recordInbound, sendMessage, type InboundMessage, type Thread } from "./messaging";

const CATALOGUE_SIZE = 8;

const greeting = (store: string, name: string | null) =>
  `Namaste${name ? ` ${name.split(/\s+/)[0]}` : ""}! Welcome to *${store}*.\n\nAsk me about any product, or reply:\n*1* to see what's in stock\n*2* to check an order\n*3* to talk to a person`;

async function catalogue(org: Organization): Promise<string> {
  const where = { orgId: org.id, isActive: true, stock: { gt: 0 } };
  const [products, total] = await Promise.all([
    prisma.product.findMany({ where, orderBy: { createdAt: "asc" }, take: CATALOGUE_SIZE }),
    prisma.product.count({ where }),
  ]);
  if (products.length === 0) return "We're restocking right now. Tell me what you're looking for and the team will help.";
  const more = total - products.length;
  return [
    `*${org.name}*, in stock now:`,
    "",
    ...products.map((p) => `*${p.name}*  ${formatINR(Number(p.price))}`),
    "",
    more > 0 ? `…and ${more} more. Tell me what you're looking for, or type *buy* and a product name.` : "Type *buy* and a product name to order.",
  ].join("\n");
}

async function reply(thread: Thread, body: string, origin: "ASSISTANT" | "RULE" | "SYSTEM") {
  await sendMessage(thread, body, { origin });
}

async function buy(thread: Thread, query: string): Promise<void> {
  const [match] = await searchProducts(thread.contact.orgId, query, 1);
  if (!match) {
    await reply(thread, `I couldn't find "${query.slice(0, 60)}". Reply *1* to see what's in stock.`, "ASSISTANT");
    return;
  }
  try {
    const order = await checkout(thread.contact.orgId, thread.contact, [{ productId: match.id, quantity: 1 }]);
    await reply(thread, order.message, "ASSISTANT");
  } catch (error) {
    log.warn("router", "Direct checkout failed", error);
    await escalate(thread.conversation.id, `Wants to buy ${match.name}, but checkout failed`);
    await reply(thread, "I couldn't create the payment link just now. Our team will help you finish this order here.", "SYSTEM");
  }
}

async function askAssistant(org: Organization, thread: Thread, text: string, messageId: string): Promise<void> {
  if (text === "1") return reply(thread, await catalogue(org), "ASSISTANT");
  if (text === "3") {
    await escalate(thread.conversation.id, "Asked for a person from the menu");
    return reply(thread, "Connecting you to our team. Someone will reply here shortly.", "ASSISTANT");
  }
  const answer = await assistantReply(thread, text === "2" ? "What is the status of my order?" : text, messageId);
  if (answer) return reply(thread, answer, "ASSISTANT");

  await escalate(thread.conversation.id, "The assistant couldn't answer");
  await reply(thread, "Let me get someone from the team to help you with this. They'll reply here shortly.", "SYSTEM");
}

async function addTag(conversationId: string, tagId: string | null): Promise<void> {
  if (!tagId) return;
  const link = { conversationId, tagId };
  await prisma.conversationTag.upsert({ where: { conversationId_tagId: link }, update: {}, create: link });
}

async function applyRule(
  org: Organization,
  rule: AutomationRule,
  thread: Thread,
  text: string,
  messageId: string,
  hours: BusinessHours | null,
): Promise<void> {
  switch (rule.action) {
    case "SEND_TEXT":
    case "SET_TAG": {
      const away = rule.trigger === "OUTSIDE_HOURS" ? hours?.outOfOfficeMessage?.trim() : null;
      const body = rule.responseText?.trim() || away;
      if (body) await reply(thread, body, "RULE");
      return;
    }
    case "SEND_GREETING":
      return reply(thread, rule.responseText?.trim() || greeting(org.name, thread.contact.name), "RULE");
    case "SEND_CATALOG":
      return reply(thread, await catalogue(org), "RULE");
    case "ESCALATE_TO_HUMAN":
      await escalate(thread.conversation.id, `Rule: ${rule.name}`);
      return reply(thread, rule.responseText?.trim() || "Thanks. Someone from our team will reply here shortly.", "RULE");
    case "FORWARD_TO_AI":
      return askAssistant(org, thread, text, messageId);
  }
}

export async function handleInbound(input: InboundMessage & { openedStoreLink?: boolean; isRetry?: boolean }): Promise<void> {
  const org = await prisma.organization.findUnique({ where: { id: input.orgId } });
  if (!org) throw new Error("Store not found");

  const { contact, conversation, message, isFirst } = await recordInbound(input);
  const thread: Thread = { contact, conversation };
  const text = input.text.trim();

  if (input.isRetry) {
    const answered = await prisma.message.findFirst({
      where: {
        conversationId: conversation.id,
        direction: "OUTBOUND",
        status: { not: "FAILED" },
        createdAt: { gt: message.createdAt },
      },
      select: { id: true },
    });
    if (answered) return;
  }

  const intent = optOutIntent(text);
  if (intent) {
    await prisma.contact.update({
      where: { id: contact.id },
      data: { optedOutAt: intent === "stop" ? new Date() : null },
    });
    await reply(
      thread,
      intent === "stop"
        ? `You won't get offers from *${org.name}* any more. You can still message us about orders. Reply *START* to opt back in.`
        : `Welcome back! You'll hear about offers from *${org.name}* again.`,
      "SYSTEM",
    );
    return;
  }

  // A person has this chat.
  if (conversation.isEscalated) return;

  if (input.openedStoreLink) return reply(thread, greeting(org.name, contact.name), "ASSISTANT");

  const hours = org.businessHoursSchedule as unknown as BusinessHours | null;
  const isOutsideHours = !isWithinBusinessHours(hours, org.timezone);
  const rules = await prisma.automationRule.findMany({
    where: { orgId: org.id, isActive: true },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
  });
  const { tagging, answering: rule } = planRules(rules, {
    text,
    isFirstMessage: isFirst,
    isOutsideHours,
    isMedia: Boolean(input.media),
  });
  for (const matched of rule ? [...tagging, rule] : tagging) await addTag(conversation.id, matched.tagId);

  // "buy silk saree" is an order even when a broad keyword rule would answer with the catalogue.
  const purchase = text.match(/^buy\s+(.{2,})$/i);
  if (purchase && (!rule || rule.trigger === "ALL_MESSAGES" || rule.action === "SEND_CATALOG")) {
    return buy(thread, purchase[1]);
  }

  // The assistant can't see attachments (often payment screenshots), so a person should.
  if (input.media && (!rule || rule.action === "FORWARD_TO_AI")) {
    await escalate(conversation.id, "Sent a photo or file");
    return reply(thread, "Got it, thanks. Someone from the team will take a look and reply here.", "SYSTEM");
  }
  if (rule) return applyRule(org, rule, thread, text, message.id, hours);
  if (isOutsideHours && hours?.outOfOfficeMessage?.trim()) {
    return reply(thread, hours.outOfOfficeMessage.trim(), "RULE");
  }
  if (text) await askAssistant(org, thread, text, message.id);
}
