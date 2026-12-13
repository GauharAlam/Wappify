import { Request, Response } from "express";
import { z } from "zod";
import { sendTextMessage } from "../services/whatsapp.service";
import { checkoutProductDirect } from "../services/checkout.service";

const sendMessageSchema = z.object({
  orgId: z.string().min(1),
  to: z.string().min(6),
  message: z.string().min(1).max(4096),
});

const sendCheckoutSchema = z.object({
  orgId: z.string().min(1),
  to: z.string().min(6),
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(50).optional().default(1),
  customerName: z.string().optional(),
});

function isAuthorizedInternalRequest(req: Request): boolean {
  const expectedToken = process.env.BACKEND_INTERNAL_API_TOKEN;
  return Boolean(expectedToken && req.header("x-wappify-internal-token") === expectedToken);
}

export const sendMessage = async (req: Request, res: Response): Promise<void> => {
  if (!isAuthorizedInternalRequest(req)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsed = sendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "orgId, to, and message are required" });
    return;
  }

  await sendTextMessage(parsed.data.orgId, parsed.data.to, parsed.data.message);
  res.status(202).json({ success: true });
};

export const sendCheckoutLink = async (req: Request, res: Response): Promise<void> => {
  if (!isAuthorizedInternalRequest(req)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsed = sendCheckoutSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "orgId, to, and productId are required" });
    return;
  }

  try {
    const result = await checkoutProductDirect({
      orgId: parsed.data.orgId,
      to: parsed.data.to,
      productId: parsed.data.productId,
      quantity: parsed.data.quantity,
      customerName: parsed.data.customerName,
      sendMessage: true,
    });
    res.status(200).json({ success: true, data: result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create checkout link";
    res.status(400).json({ success: false, error: message });
  }
};
