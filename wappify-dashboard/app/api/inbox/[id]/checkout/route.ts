import { z } from "zod";
import { api } from "@/lib/api";
import { audit } from "@/lib/audit";
import { backend } from "@/lib/backend";
import { takeOver } from "@/lib/conversations";

const items = z
  .array(z.object({ productId: z.string(), quantity: z.number().int().min(1).max(50) }))
  .min(1, "Choose at least one product.")
  .max(20);

/** Sends the customer a bill with a payment link. */
export const POST = api({ body: z.object({ items }) }, async ({ session, params, body }) => {
  const { id } = await takeOver(session, params.id);
  const order = await backend.checkout({
    orgId: session.org.id,
    conversationId: id,
    memberId: session.member.id,
    items: body.items,
  });
  await audit(session, "SEND_CHECKOUT_LINK", "Order", order.orderId, { conversationId: id, total: order.total });
  return order;
});
