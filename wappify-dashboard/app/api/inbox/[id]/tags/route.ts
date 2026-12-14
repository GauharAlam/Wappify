import { prisma } from "@wappify/db";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import { requireConversation } from "@/lib/conversations";

export const PUT = api({ body: z.object({ tagId: z.string(), on: z.boolean() }) }, async ({ session, params, body }) => {
  const { id: conversationId } = await requireConversation(session.org.id, params.id);
  const tag = await prisma.tag.findFirst({ where: { id: body.tagId, orgId: session.org.id } });
  if (!tag) throw new ApiError(404, "That tag was deleted.");

  const key = { conversationId, tagId: tag.id };
  if (body.on) {
    await prisma.conversationTag.upsert({ where: { conversationId_tagId: key }, update: {}, create: key });
  } else {
    await prisma.conversationTag.deleteMany({ where: key });
  }
  // Tags live outside the conversation row, so nudge open inboxes to refresh.
  await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
});
