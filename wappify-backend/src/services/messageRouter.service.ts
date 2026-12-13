import { generateAIResponse } from "./gemini.service";
import {
  sendCatalogMessage,
  sendGreetingMessage,
  sendOrderInitMessage,
  sendTextMessage,
  CatalogProduct,
} from "./whatsapp.service";
import { checkoutProductDirect } from "./checkout.service";
import { logMessage } from "./chatLog.service";
import {
  getConversationHistory,
  addToConversation,
  clearConversation,
} from "./conversationStore";
import { prisma } from "../lib/prisma";
import { isWithinBusinessHours, type BusinessHoursSchedule } from "../lib/businessHours";

const evaluateAutomationRules = async (
  orgId: string,
  messageText: string,
  isFirstMessage: boolean,
  isOutsideHours: boolean,
  isMedia: boolean,
) => {
  const rules = await prisma.automationRule.findMany({
    where: { orgId, isActive: true },
    orderBy: { priority: "asc" },
  });

  const normalizedText = messageText.toLowerCase().trim();

  for (const rule of rules) {
    if (rule.trigger === "OUTSIDE_HOURS" && isOutsideHours) return rule;
    if (rule.trigger === "FIRST_MESSAGE" && isFirstMessage) return rule;
    if (rule.trigger === "MEDIA_RECEIVED" && isMedia) return rule;
    if (rule.trigger === "ALL_MESSAGES") return rule;

    if (rule.trigger === "KEYWORD") {
      const matchFound = rule.keywords.some((kw) => {
        const lowerKw = kw.toLowerCase().trim();
        if (!lowerKw) return false;
        if (rule.matchMode === "EXACT") return normalizedText === lowerKw;
        if (rule.matchMode === "STARTS_WITH") return normalizedText.startsWith(lowerKw);
        return normalizedText.includes(lowerKw);
      });
      if (matchFound) return rule;
    }
  }

  return null;
};

interface DBProduct {
  id: string;
  name: string;
  price: number;
  description: string | null;
  stock: number;
}

const getActiveProducts = async (orgId: string): Promise<DBProduct[]> => {
  const products = await prisma.product.findMany({
    where: {
      ...(orgId ? { orgId } : {}),
      isActive: true,
      stock: { gt: 0 },
    },
    select: { id: true, name: true, price: true, description: true, stock: true },
    orderBy: { createdAt: "asc" },
  });

  return products.map((p) => ({
    id: p.id,
    name: p.name,
    price: Number(p.price),
    description: p.description,
    stock: p.stock,
  }));
};

const findMatchingProduct = (query: string, products: DBProduct[]): DBProduct | null => {
  const normalizedQuery = query.toLowerCase().trim();

  const exactMatch = products.find((p) => p.name.toLowerCase() === normalizedQuery);
  if (exactMatch) return exactMatch;

  const containsMatch = products.find((p) =>
    p.name.toLowerCase().includes(normalizedQuery),
  );
  if (containsMatch) return containsMatch;

  return (
    products.find((p) =>
      p.name
        .toLowerCase()
        .split(/\s+/)
        .some((word) => word.length > 3 && normalizedQuery.includes(word)),
    ) ?? null
  );
};

const sendAndLogBotMessage = async (
  orgId: string,
  to: string,
  message: string,
  customerName?: string,
) => {
  await sendTextMessage(orgId, to, message);
  await logMessage(orgId, to, "bot", message, customerName);
};

const handleBuyRequest = async (
  orgId: string,
  from: string,
  productQuery: string,
  customerName?: string,
): Promise<void> => {
  const products = await prisma.product.findMany({
    where: { orgId, isActive: true },
    select: { id: true, name: true, price: true, description: true, stock: true },
    orderBy: { createdAt: "asc" },
  });

  const matched = findMatchingProduct(
    productQuery,
    products.map((p) => ({ ...p, price: Number(p.price) })),
  );

  if (!matched) {
    await sendAndLogBotMessage(
      orgId,
      from,
      `😅 Sorry! "*${productQuery}*" naam ka koi product nahi mila catalog mein.\n\n👇 Catalog dekhne ke liye *1* type karein!`,
      customerName,
    );
    return;
  }

  if (matched.stock <= 0) {
    await sendAndLogBotMessage(
      orgId,
      from,
      `😔 Uh oh! *${matched.name}* abhi out of stock hai.\n\n*1* type karein available products dekhne ke liye!`,
      customerName,
    );
    return;
  }

  try {
    await checkoutProductDirect({
      orgId,
      to: from,
      productId: matched.id,
      quantity: 1,
      customerName,
      sendMessage: true,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Checkout failed";
    console.error("[ROUTER] Fast-path buy failed:", msg);
    await sendAndLogBotMessage(
      orgId,
      from,
      msg.includes("not configured")
        ? "😔 Store payment setup abhi pending hai. Please kuch der baad try karein!"
        : "😔 Order process mein problem aayi. Please thodi der baad dobara try karein!",
      customerName,
    );
  }
};

const handleAIOrBuyIntent = async (
  orgId: string,
  from: string,
  trimmedText: string,
  customerName?: string,
) => {
  const lower = trimmedText.toLowerCase();
  const buyCommandMatch = trimmedText.match(/^buy\s+(.+)$/i);
  if (buyCommandMatch) {
    await handleBuyRequest(orgId, from, buyCommandMatch[1].trim(), customerName);
  } else if (trimmedText === "2" || lower === "order" || lower === "buy") {
    const sent = await sendOrderInitMessage(orgId, from);
    await logMessage(orgId, from, "bot", sent, customerName);
  } else {
    await handleForwardToAI(orgId, from, trimmedText, customerName);
  }
};

export const routeMessage = async (
  orgId: string,
  from: string,
  messageText: string,
  customerName?: string,
  isMedia: boolean = false,
): Promise<void> => {
  const trimmedText = messageText.trim();

  if (!trimmedText && !isMedia) {
    console.warn(`[ROUTER] Empty message received from ${from} — ignoring`);
    return;
  }

  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { name: true, businessHoursSchedule: true, timezone: true },
  });

  const merchantName = org?.name || "Our Store";
  const hoursConfig = (org?.businessHoursSchedule ?? null) as BusinessHoursSchedule | null;

  const previousMessageCount = await prisma.message.count({
    where: { orgId, conversation: { contact: { waId: from } }, direction: "INBOUND" },
  });
  const isFirstMessage = previousMessageCount === 0;

  const conversation = await logMessage(
    orgId,
    from,
    "customer",
    isMedia ? "[Media Message]" : trimmedText,
    customerName,
  );

  if (conversation?.isEscalated) {
    console.log(`[ROUTER] Conversation ${conversation.id} is escalated to human. Bot skipping.`);
    return;
  }

  const isOutsideHours = !isWithinBusinessHours(hoursConfig, org?.timezone);

  const matchedRule = await evaluateAutomationRules(
    orgId,
    trimmedText,
    isFirstMessage,
    isOutsideHours,
    isMedia,
  );

  if (
    !isMedia &&
    /^buy\s+(.+)$/i.test(trimmedText) &&
    (!matchedRule || (matchedRule.action === "SEND_CATALOG" && matchedRule.trigger === "KEYWORD"))
  ) {
    await handleBuyRequest(orgId, from, trimmedText.slice(4).trim(), customerName);
    return;
  }

  if (!matchedRule) {
    if (isOutsideHours && hoursConfig?.enabled && hoursConfig.outOfOfficeMessage?.trim()) {
      await sendAndLogBotMessage(orgId, from, hoursConfig.outOfOfficeMessage.trim(), customerName);
      return;
    }

    if (!isMedia) {
      await handleAIOrBuyIntent(orgId, from, trimmedText, customerName);
    }
    return;
  }

  if (matchedRule.tagId && conversation) {
    await prisma.conversationTag.upsert({
      where: {
        conversationId_tagId: {
          conversationId: conversation.id,
          tagId: matchedRule.tagId,
        },
      },
      update: {},
      create: {
        conversationId: conversation.id,
        tagId: matchedRule.tagId,
      },
    });
  }

  switch (matchedRule.action) {
    case "SEND_TEXT": {
      const reply =
        matchedRule.responseText ||
        (matchedRule.trigger === "OUTSIDE_HOURS" ? hoursConfig?.outOfOfficeMessage?.trim() : null);
      if (reply) {
        await sendAndLogBotMessage(orgId, from, reply, customerName);
      }
      break;
    }
    case "SEND_GREETING": {
      await clearConversation(orgId, from);
      const sent = await sendGreetingMessage(orgId, from, customerName, merchantName);
      await logMessage(orgId, from, "bot", sent, customerName);
      break;
    }
    case "SEND_CATALOG": {
      const activeProducts = await getActiveProducts(orgId);
      const catalogProducts: CatalogProduct[] = activeProducts.map((p) => ({
        name: p.name,
        price: p.price,
        description: p.description,
        stock: p.stock,
      }));
      const sent = await sendCatalogMessage(orgId, from, catalogProducts, merchantName);
      await logMessage(orgId, from, "bot", sent, customerName);
      break;
    }
    case "FORWARD_TO_AI": {
      if (!isMedia) {
        await handleAIOrBuyIntent(orgId, from, trimmedText, customerName);
      }
      break;
    }
    case "ESCALATE_TO_HUMAN": {
      if (conversation) {
        await prisma.conversation.update({
          where: { id: conversation.id },
          data: { isEscalated: true },
        });
        const escalateMsg =
          matchedRule.responseText || "Thank you. An agent will be with you shortly.";
        await sendAndLogBotMessage(orgId, from, escalateMsg, customerName);
      }
      break;
    }
    case "SET_TAG": {
      if (matchedRule.responseText) {
        await sendAndLogBotMessage(orgId, from, matchedRule.responseText, customerName);
      }
      break;
    }
  }
};

const handleForwardToAI = async (
  orgId: string,
  from: string,
  trimmedText: string,
  customerName?: string,
) => {
  const history = await getConversationHistory(orgId, from);
  await addToConversation(orgId, from, "user", trimmedText);
  const aiResponse = await generateAIResponse(orgId, trimmedText, history, from, customerName);
  await addToConversation(orgId, from, "model", aiResponse);
  await sendAndLogBotMessage(orgId, from, aiResponse, customerName);
};
