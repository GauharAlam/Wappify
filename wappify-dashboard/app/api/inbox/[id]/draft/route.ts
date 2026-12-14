import { z } from "zod";
import { api } from "@/lib/api";
import { backend } from "@/lib/backend";
import { requireConversation } from "@/lib/conversations";

export const POST = api({ body: z.object({ instruction: z.string().max(300).optional() }) }, async ({ session, params, body }) => {
  const { id } = await requireConversation(session.org.id, params.id);
  return backend.draft({ orgId: session.org.id, conversationId: id, instruction: body.instruction });
});
