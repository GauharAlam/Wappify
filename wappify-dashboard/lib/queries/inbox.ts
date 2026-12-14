import "server-only";
import { prisma, type MessageOrigin, type MessageStatus, type MessageType, type Prisma } from "@wappify/db";
import { displayPhone, serviceWindow } from "@wappify/core";
import { ApiError } from "@/lib/api";
import { contactName, memberName, memberSelect } from "./people";

export type InboxView = "open" | "needs-person" | "mine" | "resolved";

export interface ThreadSummary {
  id: string;
  contactId: string;
  name: string;
  phone: string;
  isTest: boolean;
  status: "OPEN" | "ASSIGNED" | "RESOLVED" | "CLOSED";
  /** A person has this chat, so the assistant stays quiet. */
  withPerson: boolean;
  reason: string | null;
  /** Set while the customer is waiting for that person to answer. */
  waitingSince: string | null;
  unread: number;
  preview: string;
  lastFrom: MessageOrigin | null;
  lastAt: string;
  assignee: { id: string; name: string } | null;
  tags: { id: string; name: string; color: string }[];
}

export interface ThreadMessage {
  id: string;
  origin: MessageOrigin;
  type: MessageType;
  content: string;
  hasMedia: boolean;
  status: MessageStatus;
  errorCode: string | null;
  author: string | null;
  at: string;
}

export interface Thread extends ThreadSummary {
  messages: ThreadMessage[];
  hasEarlier: boolean;
  /** When WhatsApp stops accepting free-form replies; null once it has. */
  replyUntil: string | null;
}

const summaryInclude = {
  contact: true,
  assignedTo: { select: memberSelect },
  tags: { include: { tag: true } },
  messages: { orderBy: { createdAt: "desc" }, take: 1, select: { origin: true } },
} satisfies Prisma.ConversationInclude;

type SummaryRow = Prisma.ConversationGetPayload<{ include: typeof summaryInclude }>;

/** Nobody picked it up: since it was handed over. Someone has it: since the customer last wrote. */
const waitingSince = (row: SummaryRow): Date =>
  (row.assignedToId ? row.contact.lastInboundAt : row.escalatedAt) ?? row.lastMessageAt ?? row.createdAt;

const toSummary = (row: SummaryRow): ThreadSummary => ({
  id: row.id,
  contactId: row.contactId,
  name: contactName(row.contact),
  phone: row.contact.isTest ? "Test chat" : displayPhone(row.contact.waId),
  isTest: row.contact.isTest,
  status: row.status,
  withPerson: row.isEscalated,
  reason: row.escalationReason,
  waitingSince: row.isEscalated && row.awaitingReply ? waitingSince(row).toISOString() : null,
  unread: row.unreadCount,
  preview: row.lastMessagePreview ?? "",
  lastFrom: row.messages[0]?.origin ?? null,
  lastAt: (row.lastMessageAt ?? row.createdAt).toISOString(),
  assignee: row.assignedTo ? { id: row.assignedTo.id, name: memberName(row.assignedTo) } : null,
  tags: row.tags.map(({ tag }) => ({ id: tag.id, name: tag.name, color: tag.color })),
});

export async function listThreads(
  orgId: string,
  options: { view: InboxView; memberId: string; search?: string; take?: number },
): Promise<{ threads: ThreadSummary[]; hasMore: boolean }> {
  const take = Math.min(options.take ?? 40, 400);
  const open = { status: { in: ["OPEN", "ASSIGNED"] } } satisfies Prisma.ConversationWhereInput;
  const views: Record<InboxView, Prisma.ConversationWhereInput> = {
    open,
    "needs-person": { ...open, isEscalated: true, awaitingReply: true },
    mine: { ...open, assignedToId: options.memberId },
    resolved: { status: { in: ["RESOLVED", "CLOSED"] } },
  };

  const rows = await prisma.conversation.findMany({
    where: {
      orgId,
      contact: {
        isTest: false,
        ...(options.search
          ? {
              OR: [
                { name: { contains: options.search, mode: "insensitive" } },
                { waId: { contains: options.search.replace(/\D/g, "") || options.search } },
              ],
            }
          : {}),
      },
      // Searching looks everywhere, not just in the tab you happen to be on.
      ...(options.search ? {} : views[options.view]),
    },
    include: summaryInclude,
    orderBy:
      options.view === "needs-person" && !options.search
        ? { escalatedAt: "asc" } // Longest wait first.
        : { lastMessageAt: { sort: "desc", nulls: "last" } },
    take: take + 1,
  });
  return { threads: rows.slice(0, take).map(toSummary), hasMore: rows.length > take };
}

export async function getThread(
  orgId: string,
  where: { id: string } | { contactId: string },
  take = 60,
): Promise<Thread> {
  const limit = Math.min(take, 1000);
  const row = await prisma.conversation.findFirst({ where: { ...where, orgId }, include: summaryInclude });
  if (!row) throw new ApiError(404, "We couldn't find that conversation.");

  const messages = await prisma.message.findMany({
    where: { conversationId: row.id },
    include: { senderMember: { select: memberSelect } },
    orderBy: { createdAt: "desc" },
    take: limit + 1,
  });
  const window = serviceWindow(row.contact.lastInboundAt);
  return {
    ...toSummary(row),
    hasEarlier: messages.length > limit,
    replyUntil: row.contact.isTest || window.open ? (window.closesAt ?? new Date()).toISOString() : null,
    messages: messages
      .slice(0, limit)
      .reverse()
      .map((m) => ({
        id: m.id,
        origin: m.origin,
        type: m.type,
        content: m.content,
        hasMedia: Boolean(m.mediaUrl),
        status: m.status,
        errorCode: m.errorCode,
        author: m.senderMember ? memberName(m.senderMember) : null,
        at: m.createdAt.toISOString(),
      })),
  };
}
