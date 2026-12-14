import { z } from "zod";
import { api } from "@/lib/api";
import { backend } from "@/lib/backend";
import { takeOver } from "@/lib/conversations";
import { getThread } from "@/lib/queries/inbox";

export const POST = api(
  { body: z.object({ body: z.string().trim().min(1, "Write a message first.").max(4096, "That's too long for WhatsApp.") }) },
  async ({ session, params, body }) => {
    const { id } = await takeOver(session, params.id);
    await backend.sendMessage({ orgId: session.org.id, conversationId: id, memberId: session.member.id, body: body.body });
    return getThread(session.org.id, { id });
  },
);
