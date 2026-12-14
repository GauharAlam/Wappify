import { prisma } from "@wappify/db";
import { formatINR } from "@wappify/core";
import type { Thread } from "../messaging";
import { runTool } from "./tools";

type Product = { id: string; name: string; price: number; stock: number; description: string | null };
type CartLine = { productId: string; name: string; quantity: number; unitPrice: number };

const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, ek: 1, two: 2, do: 2, three: 3, teen: 3, four: 4, five: 5 };

const quantityIn = (text: string): number => {
  const digits = text.match(/\b([1-9]\d?)\b/);
  if (digits) return Number(digits[1]);
  const word = text.split(/\s+/).find((w) => NUMBER_WORDS[w]);
  return word ? NUMBER_WORDS[word] : 1;
};

/** Questions about how the shop works, and the words its instructions would use to answer them. */
const POLICIES = [
  { asks: /\b(deliver|delivery|shipping|ship|dispatch)\b/, answers: /deliver|shipping|dispatch/i },
  { asks: /\b(return|exchange|cancel)/, answers: /return|exchange|cancel/i },
];

/** The store's own lines on the subject, if the question is about a policy and not about an order. */
async function fromInstructions(orgId: string, lower: string): Promise<string | null> {
  const policy = POLICIES.find(({ asks }) => asks.test(lower));
  if (!policy || /\b(my|order|parcel|track|status)\b/.test(lower)) return null;
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { aiContext: true } });
  const lines = (org?.aiContext ?? "").split("\n").filter((line) => policy.answers.test(line) && !line.trim().endsWith("?"));
  return lines.length > 0 ? lines.join("\n") : null;
}

/**
 * Keyword-driven stand-in used when OPENROUTER_API_KEY is missing outside production. It calls the
 * same tools as the real one, so carts, stock and orders behave the same; only the phrasing is canned.
 */
export async function offlineReply(thread: Thread, text: string): Promise<string> {
  const lower = text.toLowerCase();
  const tool = (name: string, args: Record<string, unknown> = {}) => runTool(thread, name, args);

  if (/\b(human|agent|person|manager|refund|complaint|damaged|broken|talk to)\b/.test(lower)) {
    await tool("escalate_to_human", { reason: text.slice(0, 120) });
    return "I'm passing this to our team now. Someone will reply to you here shortly.";
  }

  const policy = await fromInstructions(thread.contact.orgId, lower);
  if (policy) return `${policy}\n\nAnything you'd like to order?`;

  if (/\b(where|track|status|delivery|delivered|kahan)\b/.test(lower) && /\b(order|parcel|package|delivery|it)\b/.test(lower)) {
    const { orders } = (await tool("check_order_status")) as {
      orders: Array<{ id: string; status: string; total: number; trackingUrl: string | null }>;
    };
    if (orders.length === 0) return "I can't find an order on this number yet. Want to see what's in stock?";
    const [latest] = orders;
    return `Your order *#${latest.id}* (${formatINR(latest.total)}) is *${latest.status.toLowerCase()}*.${
      latest.trackingUrl ? `\nTrack it: ${latest.trackingUrl}` : ""
    }`;
  }

  if (/\b(checkout|check out|pay|payment|bill|done|that's all|bas)\b/.test(lower)) {
    const result = await tool("checkout");
    if (!result.ok) return `${result.error} Tell me what you'd like and I'll add it.`;
    const order = result as unknown as { shortId: string; total: number; paymentUrl: string };
    return `Order *#${order.shortId}* is ready. Total *${formatINR(order.total)}*.\n\nPay here: ${order.paymentUrl}`;
  }

  if (/\bcart\b/.test(lower) && !/\badd\b/.test(lower)) {
    const cart = (await tool("view_cart")) as { items: CartLine[]; total: number };
    if (cart.items.length === 0) return "Your cart is empty. What are you looking for?";
    return `${cart.items.map((i) => `${i.quantity} × ${i.name}`).join("\n")}\n\nTotal *${formatINR(cart.total)}*. Ready to pay?`;
  }

  if (/\b(remove|delete|hatao)\b/.test(lower)) {
    const cart = (await tool("view_cart")) as { items: CartLine[] };
    const item = cart.items.find((i) => i.name.toLowerCase().split(/\s+/).some((w) => w.length > 3 && lower.includes(w)));
    if (!item) return "Which item should I remove?";
    const after = (await tool("remove_from_cart", { productId: item.productId })) as { total: number };
    return `Removed *${item.name}*. Your total is now *${formatINR(after.total)}*.`;
  }

  const { products } = (await tool("search_catalog", { query: text })) as { products: Product[] };

  if (/\b(add|want|buy|order|take|chahiye|lena|book|i'll)\b/.test(lower) && products.length > 0) {
    const [match] = products;
    const quantity = quantityIn(lower);
    const result = await tool("add_to_cart", { productId: match.id, quantity });
    if (!result.ok) return String(result.error);
    return `Added ${quantity} × *${match.name}*. Your total is *${formatINR(result.total as number)}*.\n\nAnything else, or shall I send the payment link?`;
  }

  if (products.length > 0) {
    const list = products
      .slice(0, 3)
      .map((p) => `*${p.name}* ${formatINR(p.price)}${p.stock === 0 ? " (out of stock)" : p.stock <= 5 ? ` (only ${p.stock} left)` : ""}`);
    return `Yes, here's what we have:\n\n${list.join("\n")}\n\nWhich one should I add?`;
  }

  const { products: all } = (await tool("search_catalog")) as { products: Product[] };
  if (all.length === 0) return "We're still adding products to this store. Someone from the team will help you here.";
  return `I couldn't find that. We do have:\n\n${all.slice(0, 4).map((p) => `*${p.name}* ${formatINR(p.price)}`).join("\n")}\n\nWould any of these work?`;
}
