import {
  Content,
  FunctionCallingConfigMode,
  GoogleGenAI,
  Part,
} from "@google/genai";
import { prisma } from "../lib/prisma";
import { AI_TOOL_DECLARATIONS, executeAITool } from "./aiTools.service";

const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const MAX_TOOL_ROUNDS = 5;

const getGeminiClient = (): GoogleGenAI => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set in environment variables");
  }
  return new GoogleGenAI({ apiKey });
};

interface MerchantContextData {
  merchantName: string;
  aiContext: string | null;
  products: Array<{
    id: string;
    name: string;
    price: number;
    description: string | null;
    stock: number;
  }>;
}

export const getMerchantContextData = async (orgId: string): Promise<MerchantContextData> => {
  if (!orgId) {
    return { merchantName: "Our Store", aiContext: null, products: [] };
  }

  const merchant = await prisma.organization.findUnique({
    where: { id: orgId },
    select: {
      name: true,
      aiContext: true,
      products: {
        where: { isActive: true },
        select: { id: true, name: true, price: true, description: true, stock: true },
        orderBy: { createdAt: "asc" },
        take: 25,
      },
    },
  });

  if (!merchant) {
    return { merchantName: "Our Store", aiContext: null, products: [] };
  }

  return {
    merchantName: merchant.name,
    aiContext: merchant.aiContext,
    products: merchant.products.map((p) => ({
      id: p.id,
      name: p.name,
      price: Number(p.price),
      description: p.description,
      stock: p.stock,
    })),
  };
};

const buildSystemInstruction = (data: MerchantContextData): string => {
  const { merchantName, aiContext, products } = data;

  const catalogPreview =
    products.length > 0
      ? products
          .map(
            (p) =>
              `- [${p.id}] ${p.name} | ₹${p.price} | Stock: ${p.stock} | ${p.description || "No description"}`,
          )
          .join("\n")
      : "No products currently listed.";

  const customContext = aiContext?.trim()
    ? `\n\nMERCHANT BRAND INSTRUCTIONS:\n${aiContext.trim()}`
    : "";

  return `
You are a helpful, concise WhatsApp commerce concierge for "${merchantName}".

COMMUNICATION STYLE:
- Match the customer's language cleanly (friendly Hinglish or clear English).
- Keep messages formatted for WhatsApp: concise (3–6 lines unless sharing an itemized cart/checkout summary), crisp bullets, sparing emojis.
- Never invent product prices, stock, payment URLs, or order statuses — ALWAYS use your tools!

AVAILABLE TOOLS & WORKFLOW:
1. Call \`search_catalog\` when the customer asks for products, recommendations, or pricing.
2. Call \`add_to_cart\`, \`view_cart\`, and \`remove_from_cart\` when the customer adds or adjusts items in their bag.
3. Call \`checkout_cart\` whenever the customer wants to buy, pay, or check out — include the returned \`paymentUrl\` (and \`upiId\` if UPI mode) directly in your reply!
4. Call \`check_order_status\` when the customer asks about an existing order or delivery.
5. Call \`escalate_to_human\` if the customer explicitly asks for a human agent or needs manual support.

STORE CATALOG SNAPSHOT (verify live stock via tools when adding/checking out):
${catalogPreview}
${customContext}
`.trim();
};

export const generateAIResponse = async (
  orgId: string,
  userMessage: string,
  conversationHistory: Content[] = [],
  customerWaId?: string,
  customerName?: string,
): Promise<string> => {
  try {
    const ai = getGeminiClient();
    const contextData = await getMerchantContextData(orgId);
    const systemInstruction = buildSystemInstruction(contextData);
    const enableTools = Boolean(orgId && customerWaId);

    const chat = ai.chats.create({
      model: DEFAULT_MODEL,
      history: conversationHistory,
      config: {
        systemInstruction,
        temperature: 0.6,
        ...(DEFAULT_MODEL.startsWith("gemini-2.5")
          ? { thinkingConfig: { thinkingBudget: 0 } }
          : {}),
        ...(enableTools
          ? {
              tools: [{ functionDeclarations: AI_TOOL_DECLARATIONS }],
              toolConfig: {
                functionCallingConfig: {
                  mode: FunctionCallingConfigMode.AUTO,
                },
              },
            }
          : {}),
      },
    });

    let totalTokens = 0;
    let response = await chat.sendMessage({ message: userMessage });
    totalTokens += response.usageMetadata?.totalTokenCount ?? 0;

    let rounds = 0;
    while (
      enableTools &&
      response.functionCalls &&
      response.functionCalls.length > 0 &&
      rounds < MAX_TOOL_ROUNDS
    ) {
      rounds++;
      const functionResponseParts: Part[] = [];

      for (const call of response.functionCalls) {
        if (!call.name) continue;
        const result = await executeAITool({
          orgId,
          customerWaId: customerWaId!,
          customerName,
          toolName: call.name,
          args: (call.args ?? {}) as Record<string, unknown>,
        });

        functionResponseParts.push({
          functionResponse: {
            name: call.name,
            response: { output: result },
          },
        });
      }

      if (functionResponseParts.length === 0) break;
      response = await chat.sendMessage({ message: functionResponseParts });
      totalTokens += response.usageMetadata?.totalTokenCount ?? 0;
    }

    if (orgId && totalTokens > 0) {
      prisma.organization
        .update({
          where: { id: orgId },
          data: { geminiTokensUsed: { increment: totalTokens } },
        })
        .catch((err) => {
          console.error("[GEMINI METRICS] Failed to track token count:", err);
        });
    }

    const text = response.text?.trim();
    if (!text) {
      return "Mujhe samajh nahi aaya! 😅 Kya aap thoda clearly bata sakte hain? Aap *1* type karke catalog bhi dekh sakte hain.";
    }

    return text;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[GEMINI ERROR] Failed to generate AI response:", message);

    if (message.includes("API_KEY")) {
      throw new Error("Invalid Gemini API Key. Check GEMINI_API_KEY in environment variables.");
    }

    if (message.includes("quota") || message.includes("429")) {
      return "Abhi server busy hai! 🙏 Thodi der baad try karein. Meanwhile *1* type karein catalog dekhne ke liye.";
    }

    return "Kuch technical issue aa gaya! 😅 Thodi der mein dobara try karein ya *1* type karein catalog dekhne ke liye.";
  }
};
