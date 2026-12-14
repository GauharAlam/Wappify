import { prisma, type Prisma } from "@wappify/db";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { requireConversation, takeOver } from "@/lib/conversations";
import { getThread } from "@/lib/queries/inbox";

export const GET = api({}, ({ session, params, query }) =>
  getThread(session.org.id, { id: params.id }, Number(query.get("take")) || undefined),
);

const change = z.discriminatedUnion("action", [
  z.object({ action: z.literal("read") }),
  z.object({ action: z.literal("take-over") }),
  z.object({ action: z.literal("hand-back") }),
  z.object({ action: z.literal("resolve") }),
  z.object({ action: z.literal("reopen") }),
  z.object({ action: z.literal("assign"), memberId: z.string().nullable() }),
]);

const withAssistant = { isEscalated: false, escalatedAt: null, escalationReason: null, assignedToId: null };

export const PATCH = api({ body: change }, async ({ session, params, body }) => {
  const conversation = await requireConversation(session.org.id, params.id);

  if (body.action === "take-over") {
    await takeOver(session, conversation.id);
  } else {
    let data: Prisma.ConversationUncheckedUpdateInput;
    switch (body.action) {
      case "read":
        if (conversation.unreadCount === 0) return null;
        data = { unreadCount: 0 };
        break;
      case "hand-back":
        data = { ...withAssistant, status: "OPEN" };
        break;
      // If the customer writes again, the assistant picks it up first.
      case "resolve":
        data = { ...withAssistant, status: "RESOLVED", unreadCount: 0 };
        break;
      case "reopen":
        data = { status: "OPEN" };
        break;
      case "assign": {
        const { memberId } = body;
        if (memberId && !(await prisma.orgMember.findFirst({ where: { id: memberId, orgId: session.org.id, isActive: true } }))) {
          throw new ApiError(400, "That person is no longer on your team.");
        }
        data = {
          assignedToId: memberId,
          status: memberId ? "ASSIGNED" : "OPEN",
          isEscalated: true,
          escalatedAt: conversation.escalatedAt ?? new Date(),
        };
      }
    }
    await prisma.conversation.update({ where: { id: conversation.id }, data });
  }
  if (body.action !== "read") await audit(session, "UPDATE_CONVERSATION", "Conversation", conversation.id, body);
  return getThread(session.org.id, { id: conversation.id });
});
