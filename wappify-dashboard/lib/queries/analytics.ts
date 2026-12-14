import "server-only";
import { prisma, Prisma } from "@wappify/db";
import { dayKey } from "@/lib/time";

const DAY = 24 * 60 * 60 * 1000;

export interface Analytics {
  days: number;
  /** One entry per calendar day in the store's timezone, oldest first, with no gaps. */
  daily: { date: string; revenue: number; orders: number; assistant: number; people: number }[];
  totals: { revenue: number; orders: number; customers: number; buyers: number };
  previous: { revenue: number; orders: number; customers: number; buyers: number };
  /** Of the chats customers wrote in, how many never needed a person. */
  handled: { chats: number; byAssistant: number };
  topProducts: { name: string; image: string | null; quantity: number; revenue: number }[];
  /** Messages received, [weekday 0=Mon][hour]. */
  busy: number[][];
}

const paid = Prisma.sql`o."status" IN ('PAID', 'SHIPPED', 'DELIVERED')`;
const num = (value: unknown) => Number(value ?? 0);

/** Timestamps are stored as UTC without a zone, so they're labelled UTC before converting. */
const local = (column: Prisma.Sql, tz: string) => Prisma.sql`(${column} AT TIME ZONE 'UTC' AT TIME ZONE ${tz})`;

/** A moment as those columns store it. A bare Date would be compared in the session's timezone instead. */
const utc = (date: Date) => Prisma.sql`(${date.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;

export async function getAnalytics(orgId: string, timezone: string, days: number): Promise<Analytics> {
  const now = Date.now();
  const dates = Array.from({ length: days }, (_, i) => dayKey(now - (days - 1 - i) * DAY, timezone));
  // Midnight at the start of the first day, in the store's timezone.
  const [{ start }] = await prisma.$queryRaw<[{ start: Date }]>`
    SELECT (${dates[0]}::timestamp AT TIME ZONE ${timezone}) AT TIME ZONE 'UTC' AS start`;
  const before = new Date(start.getTime() - days * DAY);
  const since = utc(start);

  const totals = (from: Date, to: Date) => prisma.$queryRaw<[Record<string, unknown>]>`
    SELECT COALESCE(SUM(o."totalAmount"), 0) AS revenue, COUNT(*) AS orders, COUNT(DISTINCT o."contactId") AS buyers,
      (SELECT COUNT(DISTINCT m."conversationId") FROM "Message" m
        JOIN "Conversation" c ON c."id" = m."conversationId" JOIN "Contact" k ON k."id" = c."contactId"
        WHERE m."orgId" = ${orgId} AND m."origin" = 'CUSTOMER' AND NOT k."isTest"
          AND m."createdAt" >= ${utc(from)} AND m."createdAt" < ${utc(to)}) AS customers
    FROM "Order" o JOIN "Contact" k ON k."id" = o."contactId"
    WHERE o."orgId" = ${orgId} AND NOT k."isTest" AND ${paid} AND o."paidAt" >= ${utc(from)} AND o."paidAt" < ${utc(to)}`;

  const [sales, replies, [current], [previous], [handled], products, busy] = await Promise.all([
    prisma.$queryRaw<{ date: string; revenue: unknown; orders: unknown }[]>`
      SELECT to_char(${local(Prisma.sql`o."paidAt"`, timezone)}, 'YYYY-MM-DD') AS date,
        SUM(o."totalAmount") AS revenue, COUNT(*) AS orders
      FROM "Order" o JOIN "Contact" k ON k."id" = o."contactId"
      WHERE o."orgId" = ${orgId} AND NOT k."isTest" AND ${paid} AND o."paidAt" >= ${since}
      GROUP BY 1`,
    prisma.$queryRaw<{ date: string; assistant: unknown; people: unknown }[]>`
      SELECT to_char(${local(Prisma.sql`m."createdAt"`, timezone)}, 'YYYY-MM-DD') AS date,
        COUNT(*) FILTER (WHERE m."origin" IN ('ASSISTANT', 'RULE', 'SYSTEM')) AS assistant,
        COUNT(*) FILTER (WHERE m."origin" = 'AGENT') AS people
      FROM "Message" m JOIN "Conversation" c ON c."id" = m."conversationId" JOIN "Contact" k ON k."id" = c."contactId"
      WHERE m."orgId" = ${orgId} AND NOT k."isTest" AND m."createdAt" >= ${since}
      GROUP BY 1`,
    totals(start, new Date(now + DAY)),
    totals(before, start),
    prisma.$queryRaw<[{ chats: unknown; assistant: unknown }]>`
      SELECT COUNT(*) AS chats, COUNT(*) FILTER (WHERE people = 0 AND NOT waiting) AS assistant FROM (
        SELECT c."id", c."isEscalated" AS waiting,
          COUNT(*) FILTER (WHERE m."origin" = 'CUSTOMER') AS customers,
          COUNT(*) FILTER (WHERE m."origin" = 'AGENT') AS people
        FROM "Message" m JOIN "Conversation" c ON c."id" = m."conversationId" JOIN "Contact" k ON k."id" = c."contactId"
        WHERE m."orgId" = ${orgId} AND NOT k."isTest" AND m."createdAt" >= ${since}
        GROUP BY c."id"
      ) chats WHERE customers > 0`,
    prisma.$queryRaw<{ name: string; image: string | null; quantity: unknown; revenue: unknown }[]>`
      SELECT p."name", p."imageUrl" AS image, SUM(i."quantity") AS quantity, SUM(i."quantity" * i."priceAtTime") AS revenue
      FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId" JOIN "Product" p ON p."id" = i."productId"
        JOIN "Contact" k ON k."id" = o."contactId"
      WHERE o."orgId" = ${orgId} AND NOT k."isTest" AND ${paid} AND o."paidAt" >= ${since}
      GROUP BY p."id" ORDER BY revenue DESC LIMIT 6`,
    prisma.$queryRaw<{ day: number; hour: number; count: unknown }[]>`
      SELECT EXTRACT(ISODOW FROM ${local(Prisma.sql`m."createdAt"`, timezone)})::int AS day,
        EXTRACT(HOUR FROM ${local(Prisma.sql`m."createdAt"`, timezone)})::int AS hour, COUNT(*) AS count
      FROM "Message" m JOIN "Conversation" c ON c."id" = m."conversationId" JOIN "Contact" k ON k."id" = c."contactId"
      WHERE m."orgId" = ${orgId} AND NOT k."isTest" AND m."origin" = 'CUSTOMER' AND m."createdAt" >= ${since}
      GROUP BY 1, 2`,
  ]);

  const salesBy = new Map(sales.map((row) => [row.date, row]));
  const repliesBy = new Map(replies.map((row) => [row.date, row]));
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const cell of busy) grid[cell.day - 1][cell.hour] = num(cell.count);
  const summary = (row: Record<string, unknown>) => ({
    revenue: num(row.revenue),
    orders: num(row.orders),
    customers: num(row.customers),
    buyers: num(row.buyers),
  });

  return {
    days,
    daily: dates.map((date) => ({
      date,
      revenue: num(salesBy.get(date)?.revenue),
      orders: num(salesBy.get(date)?.orders),
      assistant: num(repliesBy.get(date)?.assistant),
      people: num(repliesBy.get(date)?.people),
    })),
    totals: summary(current),
    previous: summary(previous),
    handled: { chats: num(handled.chats), byAssistant: num(handled.assistant) },
    topProducts: products.map((p) => ({ ...p, quantity: num(p.quantity), revenue: num(p.revenue) })),
    busy: grid,
  };
}
