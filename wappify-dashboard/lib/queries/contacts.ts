import "server-only";
import { prisma, type Prisma } from "@wappify/db";
import { displayPhone, REVENUE_STATUSES } from "@wappify/core";
import { segmentWhere } from "@wappify/core/server";
import { ApiError } from "@/lib/api";
import { contactName } from "./people";
import { listOrders, type OrderRow } from "./orders";

export type ContactView = "all" | "buyers" | "leads" | "lapsed" | "opted-out";

export interface ContactRow {
  id: string;
  name: string;
  phone: string;
  spent: number;
  orders: number;
  lastSeenAt: string | null;
  optedOut: boolean;
  conversationId: string | null;
  tags: { id: string; name: string; color: string }[];
}

export interface ContactDetail extends ContactRow {
  isTest: boolean;
  rawName: string | null;
  email: string | null;
  notes: string | null;
  since: string;
  recentOrders: OrderRow[];
}

const paid = { status: { in: [...REVENUE_STATUSES] } } satisfies Prisma.OrderWhereInput;

const views = (): Record<ContactView, Prisma.ContactWhereInput> => ({
  all: {},
  buyers: segmentWhere({ kind: "buyers" }),
  leads: segmentWhere({ kind: "leads" }),
  lapsed: segmentWhere({ kind: "lapsed", days: 60 }),
  "opted-out": { optedOutAt: { not: null } },
});

const rowInclude = {
  conversations: { take: 1, select: { id: true, tags: { include: { tag: true } } } },
} satisfies Prisma.ContactInclude;

async function withSpend(contacts: Prisma.ContactGetPayload<{ include: typeof rowInclude }>[]): Promise<ContactRow[]> {
  const spend = await prisma.order.groupBy({
    by: ["contactId"],
    where: { contactId: { in: contacts.map((c) => c.id) }, ...paid },
    _sum: { totalAmount: true },
    _count: true,
  });
  const byContact = new Map(spend.map((row) => [row.contactId, row]));
  return contacts.map((contact) => ({
    id: contact.id,
    name: contactName(contact),
    phone: contact.isTest ? "Test chat" : displayPhone(contact.waId),
    spent: Number(byContact.get(contact.id)?._sum.totalAmount ?? 0),
    orders: byContact.get(contact.id)?._count ?? 0,
    lastSeenAt: contact.lastInboundAt?.toISOString() ?? null,
    optedOut: Boolean(contact.optedOutAt),
    conversationId: contact.conversations[0]?.id ?? null,
    tags: contact.conversations[0]?.tags.map(({ tag }) => ({ id: tag.id, name: tag.name, color: tag.color })) ?? [],
  }));
}

export interface ContactList {
  contacts: ContactRow[];
  counts: Record<ContactView, number>;
  hasMore: boolean;
}

export async function listContacts(
  orgId: string,
  options: { view: ContactView; search?: string; tagId?: string; take?: number },
): Promise<ContactList> {
  const take = Math.min(options.take ?? 50, 1000);
  const base: Prisma.ContactWhereInput = { orgId, isTest: false };
  const digits = options.search?.replace(/\D/g, "");
  const where = views();

  const [rows, ...totals] = await Promise.all([
    prisma.contact.findMany({
      where: {
        AND: [
          base,
          options.search ? {} : where[options.view],
          options.tagId ? { conversations: { some: { tags: { some: { tagId: options.tagId } } } } } : {},
          options.search
            ? {
                OR: [
                  { name: { contains: options.search, mode: "insensitive" } },
                  { email: { contains: options.search, mode: "insensitive" } },
                  ...(digits ? [{ waId: { contains: digits } }] : []),
                ],
              }
            : {},
        ],
      },
      include: rowInclude,
      orderBy: [{ lastInboundAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take: take + 1,
    }),
    ...Object.values(where).map((view) => prisma.contact.count({ where: { AND: [base, view] } })),
  ]);
  return {
    contacts: await withSpend(rows.slice(0, take)),
    hasMore: rows.length > take,
    counts: Object.fromEntries(Object.keys(where).map((view, i) => [view, totals[i]])) as Record<ContactView, number>,
  };
}

export async function getContact(orgId: string, id: string): Promise<ContactDetail> {
  const contact = await prisma.contact.findFirst({ where: { id, orgId }, include: rowInclude });
  if (!contact) throw new ApiError(404, "We couldn't find that customer.");
  const [[row], { orders }] = await Promise.all([
    withSpend([contact]),
    contact.isTest ? { orders: [] } : listOrders(orgId, { view: "all", contactId: id, take: 10 }),
  ]);
  return {
    ...row,
    isTest: contact.isTest,
    rawName: contact.name,
    email: contact.email,
    notes: contact.notes,
    since: contact.createdAt.toISOString(),
    recentOrders: orders,
  };
}
