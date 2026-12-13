import { FunctionDeclaration, Type } from "@google/genai";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import {
  addToCart,
  getCart,
  getOrdersByContactWaId,
  removeFromCart,
} from "./order.service";
import {
  checkoutCartForCustomer,
  checkoutProductDirect,
} from "./checkout.service";

export const AI_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "search_catalog",
    description:
      "Search the store's active products by keyword, or pass an empty query to list available in-stock products.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Optional search keyword for product name or description.",
        },
        limit: {
          type: Type.NUMBER,
          description: "Maximum number of matching products to return (default 8).",
        },
      },
    },
  },
  {
    name: "add_to_cart",
    description:
      "Add a product (by its productId from search_catalog) to the customer's shopping cart.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        productId: {
          type: Type.STRING,
          description: "The exact product ID returned by search_catalog.",
        },
        quantity: {
          type: Type.NUMBER,
          description: "Quantity to add (default 1).",
        },
      },
      required: ["productId"],
    },
  },
  {
    name: "view_cart",
    description: "Inspect items currently in the customer's shopping cart and total price.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "remove_from_cart",
    description: "Remove a product or reduce its quantity in the customer's shopping cart.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        productId: {
          type: Type.STRING,
          description: "The product ID to remove or decrement.",
        },
        quantity: {
          type: Type.NUMBER,
          description: "Optional quantity to remove; omit to remove the entire line item.",
        },
      },
      required: ["productId"],
    },
  },
  {
    name: "checkout_cart",
    description:
      "Convert the customer's cart into a pending order and generate a live Razorpay or UPI payment link. Optionally supply productId & quantity for instant single-product checkout if the cart is empty.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        productId: {
          type: Type.STRING,
          description: "Optional direct productId for instant single-item checkout.",
        },
        quantity: {
          type: Type.NUMBER,
          description: "Optional quantity when using direct productId checkout (default 1).",
        },
      },
    },
  },
  {
    name: "check_order_status",
    description: "Check recent order statuses and payment status for this customer.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "escalate_to_human",
    description:
      "Hand over the conversation to a human support agent when the customer asks for a person, refund dispute, or complex custom help.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        reason: {
          type: Type.STRING,
          description: "Short reason why human follow-up is requested.",
        },
      },
      required: ["reason"],
    },
  },
];

const searchSchema = z.object({
  query: z.string().optional(),
  limit: z.number().int().min(1).max(20).optional(),
});

const cartMutateSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(50).optional(),
});

const checkoutSchema = z.object({
  productId: z.string().min(1).optional(),
  quantity: z.number().int().min(1).max(50).optional(),
});

const escalateSchema = z.object({
  reason: z.string().min(1).max(300),
});

export async function executeAITool(params: {
  orgId: string;
  customerWaId: string;
  customerName?: string;
  toolName: string;
  args: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  const { orgId, customerWaId, customerName, toolName, args } = params;

  try {
    switch (toolName) {
      case "search_catalog": {
        const parsed = searchSchema.safeParse(args);
        const query = parsed.success ? parsed.data.query?.trim() : undefined;
        const limit = parsed.success ? parsed.data.limit ?? 8 : 8;

        const products = await prisma.product.findMany({
          where: {
            orgId,
            isActive: true,
            ...(query
              ? {
                  OR: [
                    { name: { contains: query, mode: "insensitive" } },
                    { description: { contains: query, mode: "insensitive" } },
                  ],
                }
              : {}),
          },
          select: {
            id: true,
            name: true,
            price: true,
            description: true,
            stock: true,
            currency: true,
          },
          orderBy: { createdAt: "asc" },
          take: limit,
        });

        return {
          ok: true,
          products: products.map((p) => ({
            id: p.id,
            name: p.name,
            price: Number(p.price),
            currency: p.currency,
            stock: p.stock,
            inStock: p.stock > 0,
            description: p.description,
          })),
        };
      }

      case "add_to_cart": {
        const parsed = cartMutateSchema.safeParse(args);
        if (!parsed.success) {
          return { ok: false, error: "Invalid productId or quantity." };
        }
        const cart = await addToCart(
          orgId,
          customerWaId,
          parsed.data.productId,
          parsed.data.quantity ?? 1,
          customerName,
        );
        const total = (cart?.items ?? []).reduce(
          (sum, item) => sum + Number(item.product.price) * item.quantity,
          0,
        );
        return {
          ok: true,
          items: (cart?.items ?? []).map((item) => ({
            productId: item.productId,
            name: item.product.name,
            quantity: item.quantity,
            unitPrice: Number(item.product.price),
          })),
          totalAmount: total,
        };
      }

      case "view_cart": {
        const cart = await getCart(orgId, customerWaId);
        const items = (cart?.items ?? []).map((item) => ({
          productId: item.productId,
          name: item.product.name,
          quantity: item.quantity,
          unitPrice: Number(item.product.price),
          lineTotal: Number(item.product.price) * item.quantity,
        }));
        const totalAmount = items.reduce((sum, i) => sum + i.lineTotal, 0);
        return { ok: true, items, totalAmount };
      }

      case "remove_from_cart": {
        const parsed = cartMutateSchema.safeParse(args);
        if (!parsed.success) {
          return { ok: false, error: "Invalid productId." };
        }
        const cart = await removeFromCart(
          orgId,
          customerWaId,
          parsed.data.productId,
          parsed.data.quantity,
        );
        const items = (cart?.items ?? []).map((item) => ({
          productId: item.productId,
          name: item.product.name,
          quantity: item.quantity,
          unitPrice: Number(item.product.price),
        }));
        return { ok: true, items };
      }

      case "checkout_cart": {
        const parsed = checkoutSchema.safeParse(args);
        const cart = await getCart(orgId, customerWaId);

        if ((!cart || cart.items.length === 0) && parsed.success && parsed.data.productId) {
          const direct = await checkoutProductDirect({
            orgId,
            to: customerWaId,
            productId: parsed.data.productId,
            quantity: parsed.data.quantity ?? 1,
            customerName,
            sendMessage: false,
          });
          return {
            ok: true,
            orderId: direct.orderId,
            shortOrderId: direct.shortOrderId,
            totalAmount: direct.totalAmount,
            paymentMode: direct.paymentMode,
            paymentUrl: direct.paymentUrl,
            upiId: direct.upiId,
            items: direct.items,
          };
        }

        const result = await checkoutCartForCustomer({
          orgId,
          to: customerWaId,
          customerName,
        });

        return {
          ok: true,
          orderId: result.orderId,
          shortOrderId: result.shortOrderId,
          totalAmount: result.totalAmount,
          paymentMode: result.paymentMode,
          paymentUrl: result.paymentUrl,
          upiId: result.upiId,
          items: result.items,
        };
      }

      case "check_order_status": {
        const orders = await getOrdersByContactWaId(orgId, customerWaId);
        return {
          ok: true,
          orders: orders.map((o) => ({
            shortId: o.id.slice(0, 8).toUpperCase(),
            status: o.status,
            totalAmount: Number(o.totalAmount),
            createdAt: o.createdAt.toISOString(),
            items: o.items.map((i) => ({
              name: i.product.name,
              quantity: i.quantity,
            })),
          })),
        };
      }

      case "escalate_to_human": {
        const parsed = escalateSchema.safeParse(args);
        const reason = parsed.success ? parsed.data.reason : "Requested human assistance";
        const contact = await prisma.contact.findUnique({
          where: { orgId_waId: { orgId, waId: customerWaId } },
          select: { id: true },
        });
        if (contact) {
          await prisma.conversation.updateMany({
            where: { orgId, contactId: contact.id },
            data: { isEscalated: true },
          });
        }
        return { ok: true, escalated: true, reason };
      }

      default:
        return { ok: false, error: `Unknown tool "${toolName}"` };
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Tool execution failed";
    console.warn(`[AI TOOLS] ${toolName} failed:`, message);
    return { ok: false, error: message };
  }
}
