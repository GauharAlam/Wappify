import { prisma } from "../lib/prisma";

export const logMessage = async (
  orgId: string,
  customerWaId: string,
  sender: "customer" | "bot",
  message: string,
  customerName?: string,
) => {
  if (!orgId) return null;

  try {
    const contact = await prisma.contact.upsert({
      where: { orgId_waId: { orgId, waId: customerWaId } },
      update: { ...(customerName ? { name: customerName } : {}) },
      create: { orgId, waId: customerWaId, name: customerName || null },
    });

    const conversation = await prisma.conversation.upsert({
      where: { orgId_contactId: { orgId, contactId: contact.id } },
      update: {
        lastMessageAt: new Date(),
        lastMessagePreview: message.slice(0, 100),
        unreadCount: sender === "customer" ? { increment: 1 } : undefined,
        status: sender === "customer" ? "OPEN" : undefined,
      },
      create: {
        orgId,
        contactId: contact.id,
        status: "OPEN",
        lastMessageAt: new Date(),
        lastMessagePreview: message.slice(0, 100),
        unreadCount: sender === "customer" ? 1 : 0,
      },
    });

    await prisma.message.create({
      data: {
        orgId,
        conversationId: conversation.id,
        direction: sender === "customer" ? "INBOUND" : "OUTBOUND",
        content: message,
        type: "TEXT",
      },
    });

    return conversation;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    console.error("[CHAT LOG] Failed to persist message:", msg);
    return null;
  }
};
