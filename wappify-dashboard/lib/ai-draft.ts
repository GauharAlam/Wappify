import { GoogleGenAI } from "@google/genai";

const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

export interface DraftConversationMessage {
  direction: "INBOUND" | "OUTBOUND";
  senderMemberId: string | null;
  content: string;
}

export interface DraftContextProduct {
  name: string;
  price: number;
  stock: number;
}

export interface DraftRecentOrder {
  id: string;
  status: string;
  totalAmount: number;
}

export interface GenerateDraftParams {
  storeName: string;
  aiContext?: string | null;
  customerName?: string | null;
  messages: DraftConversationMessage[];
  products: DraftContextProduct[];
  recentOrders: DraftRecentOrder[];
  instruction?: string;
}

/**
 * Generates a concise WhatsApp agent reply draft using the current @google/genai SDK.
 */
export async function generateAgentDraftReply(params: GenerateDraftParams): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the dashboard server.");
  }

  const ai = new GoogleGenAI({ apiKey });

  const catalogLines =
    params.products.length > 0
      ? params.products
          .map((p) => `- ${p.name}: ₹${p.price} (${p.stock > 0 ? `${p.stock} in stock` : "Out of stock"})`)
          .join("\n")
      : "No active products listed.";

  const orderLines =
    params.recentOrders.length > 0
      ? params.recentOrders
          .map((o) => `- Order #${o.id.slice(0, 8)}: ${o.status} (₹${o.totalAmount})`)
          .join("\n")
      : "No prior orders.";

  const transcript =
    params.messages.length > 0
      ? params.messages
          .map((m) => {
            const speaker =
              m.direction === "INBOUND"
                ? params.customerName || "Customer"
                : m.senderMemberId
                  ? "Agent"
                  : "AI Bot";
            return `${speaker}: ${m.content}`;
          })
          .join("\n")
      : "(No prior messages yet)";

  const systemInstruction = `You are drafting a human support/sales reply on WhatsApp for "${params.storeName}".
Write ONLY the suggested reply text ready to send to the customer—never add quotes, labels, or explanations.
Guidelines:
- Keep it concise (1-4 short sentences), warm, and actionable.
- Match the customer's language style (English or friendly Hinglish).
- Plain text or minimal WhatsApp *bold* only—no markdown headings, links you invented, or placeholders like [Name].
- Never fabricate prices, stock, discounts, or tracking updates outside the provided catalog and order context.${
    params.aiContext?.trim() ? `\n\nStore tone & policies:\n${params.aiContext.trim()}` : ""
  }`;

  const prompt = `Customer: ${params.customerName || "Unknown"}
Catalog snapshot:
${catalogLines}

Recent orders:
${orderLines}

Conversation transcript:
${transcript}
${params.instruction?.trim() ? `\nAgent hint: ${params.instruction.trim()}` : ""}

Draft the next reply for the agent to review and send:`;

  const response = await ai.models.generateContent({
    model: DEFAULT_MODEL,
    contents: prompt,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingBudget: 0 },
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error("Gemini returned an empty draft reply.");
  }

  return text;
}
