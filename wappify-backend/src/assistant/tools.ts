import { Type, type FunctionDeclaration } from "@google/genai";
import { prisma, type Prisma } from "@wappify/db";
import { shortOrderId } from "@wappify/core";
import { z } from "zod";
import { addToCart, cartTotal, getCart, removeFromCart, type FullCart } from "../cart";
import { checkout } from "../checkout";
import { errorMessage, log } from "../log";
import { escalate, type Thread } from "../messaging";

const productId = { type: Type.STRING, description: "The exact id returned by search_catalog." };
const quantity = { type: Type.NUMBER, description: "How many. Defaults to 1." };

export const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "search_catalog",
    description: "Search the store's products by keyword. An empty query lists what's available.",
    parameters: { type: Type.OBJECT, properties: { query: { type: Type.STRING } } },
  },
  {
    name: "add_to_cart",
    description: "Add a product to the customer's cart.",
    parameters: { type: Type.OBJECT, properties: { productId, quantity }, required: ["productId"] },
  },
  {
    name: "view_cart",
    description: "Show what's in the customer's cart and the total.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "remove_from_cart",
    description: "Remove a product from the cart, or reduce its quantity.",
    parameters: { type: Type.OBJECT, properties: { productId, quantity }, required: ["productId"] },
  },
  {
    name: "checkout",
    description:
      "Create the order and a payment link from the cart. Pass productId only to buy one product directly with an empty cart.",
    parameters: { type: Type.OBJECT, properties: { productId, quantity } },
  },
  {
    name: "check_order_status",
    description: "Look up this customer's recent orders.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "escalate_to_human",
    description:
      "Hand the chat to a person. Use it when the customer asks for one, disputes a payment, wants a refund, or is upset.",
    parameters: {
      type: Type.OBJECT,
      properties: { reason: { type: Type.STRING, description: "One short line for the team." } },
      required: ["reason"],
    },
  },
];

const count = z.coerce.number().int().min(1).max(50);
const lineArgs = z.object({ productId: z.string().min(1), quantity: count.default(1) });

const STOP_WORDS = new Set(["the", "any", "have", "you", "for", "with", "and", "show", "want", "need", "price", "please", "some", "kya", "hai", "do"]);

export async function searchProducts(orgId: string, query = "", take = 8) {
  const words = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP_WORDS.has(w));
  const or: Prisma.ProductWhereInput[] = words.flatMap((word) => {
    // "kurtas" should find "kurta".
    const stem = word.length > 4 ? word.replace(/s$/, "") : word;
    return [
      { name: { contains: stem, mode: "insensitive" as const } },
      { description: { contains: stem, mode: "insensitive" as const } },
    ];
  });
  const products = await prisma.product.findMany({
    where: { orgId, isActive: true, ...(or.length > 0 ? { OR: or } : {}) },
    orderBy: { createdAt: "asc" },
    take: or.length > 0 ? 40 : take,
  });
  if (or.length === 0) return products;

  const score = (p: (typeof products)[number]) =>
    words.reduce((sum, w) => {
      const stem = w.length > 4 ? w.replace(/s$/, "") : w;
      return sum + (p.name.toLowerCase().includes(stem) ? 2 : 0) + (p.description?.toLowerCase().includes(stem) ? 1 : 0);
    }, 0);
  return products.sort((a, b) => score(b) - score(a)).slice(0, take);
}

const cartView = (cart: FullCart | null) => ({
  ok: true,
  items: (cart?.items ?? []).map((i) => ({
    productId: i.productId,
    name: i.product.name,
    quantity: i.quantity,
    unitPrice: Number(i.product.price),
  })),
  total: cart ? cartTotal(cart) : 0,
});

/** Runs one tool call. Failures come back as data so the model can explain them to the customer. */
export async function runTool(
  thread: Thread,
  name: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const { orgId, id: contactId } = thread.contact;
  try {
    switch (name) {
      case "search_catalog": {
        const products = await searchProducts(orgId, typeof args.query === "string" ? args.query : "");
        return {
          ok: true,
          products: products.map((p) => ({
            id: p.id,
            name: p.name,
            price: Number(p.price),
            stock: p.stock,
            description: p.description,
          })),
        };
      }
      case "add_to_cart": {
        const line = lineArgs.parse(args);
        return cartView(await addToCart(orgId, contactId, line.productId, line.quantity));
      }
      case "view_cart":
        return cartView(await getCart(orgId, contactId));
      case "remove_from_cart": {
        const line = z.object({ productId: z.string().min(1), quantity: count.optional() }).parse(args);
        return cartView(await removeFromCart(orgId, contactId, line.productId, line.quantity));
      }
      case "checkout": {
        const cart = await getCart(orgId, contactId);
        const direct = !cart?.items.length && args.productId ? [lineArgs.parse(args)] : undefined;
        const { message: _message, ...result } = await checkout(orgId, thread.contact, direct);
        return { ok: true, ...result };
      }
      case "check_order_status": {
        const orders = await prisma.order.findMany({
          where: { orgId, contactId },
          include: { items: { include: { product: { select: { name: true } } } } },
          orderBy: { createdAt: "desc" },
          take: 5,
        });
        return {
          ok: true,
          orders: orders.map((o) => ({
            id: shortOrderId(o.id),
            status: o.status,
            total: Number(o.totalAmount),
            placedAt: o.createdAt.toISOString(),
            trackingUrl: o.trackingUrl,
            paymentUrl: o.status === "PENDING" ? o.paymentUrl : null,
            items: o.items.map((i) => `${i.quantity} × ${i.product.name}`),
          })),
        };
      }
      case "escalate_to_human": {
        const reason = typeof args.reason === "string" && args.reason.trim() ? args.reason : "Asked for a person";
        await escalate(thread.conversation.id, reason);
        return { ok: true, escalated: true };
      }
      default:
        return { ok: false, error: `Unknown tool ${name}` };
    }
  } catch (error) {
    log.warn("assistant", `Tool ${name} failed`, error);
    return { ok: false, error: error instanceof z.ZodError ? "Invalid arguments." : errorMessage(error) };
  }
}
