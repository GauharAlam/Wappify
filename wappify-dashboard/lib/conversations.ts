import "server-only";
import { prisma } from "@wappify/db";
import { ApiError } from "./api";
import type { StoreSession } from "./auth";

export async function requireConversation(orgId: string, id: string) {
  const conversation = await prisma.conversation.findFirst({ where: { id, orgId } });
  if (!conversation) throw new ApiError(404, "We couldn't find that conversation.");
  return conversation;
}

/** Writing to a customer makes the chat yours, so the assistant won't talk over you. */
export async function takeOver({ org, member }: StoreSession, id: string) {
  const conversation = await requireConversation(org.id, id);
  return prisma.conversation.update({
    where: { id },
    data: {
      status: "ASSIGNED",
      assignedToId: conversation.assignedToId ?? member.id,
      isEscalated: true,
      escalatedAt: conversation.isEscalated ? undefined : new Date(),
      unreadCount: 0,
    },
  });
}
