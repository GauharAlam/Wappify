import "server-only";
import { prisma } from "@wappify/db";

export interface Pulse {
  /** Chats a person has, where the customer is still waiting for an answer. */
  needsPerson: number;
  /** UPI payments a customer says they made. */
  toConfirm: number;
  toShip: number;
  /** Change when the matching lists should refresh. */
  inboxVersion: string;
  ordersVersion: string;
}

/** Polled every few seconds by every open tab, so every lookup here must stay indexed. */
export async function getPulse(orgId: string): Promise<Pulse> {
  const real = { orgId, contact: { isTest: false } };
  const [inbox, orders, needsPerson, toConfirm, toShip] = await Promise.all([
    prisma.conversation.aggregate({ where: { orgId }, _max: { updatedAt: true }, _count: true }),
    prisma.order.aggregate({ where: { orgId }, _max: { updatedAt: true }, _count: true }),
    prisma.conversation.count({
      where: { ...real, status: { in: ["OPEN", "ASSIGNED"] }, isEscalated: true, awaitingReply: true },
    }),
    prisma.order.count({ where: { ...real, status: "PENDING", paymentClaimedAt: { not: null } } }),
    prisma.order.count({ where: { ...real, status: "PAID" } }),
  ]);
  const version = (x: { _max: { updatedAt: Date | null }; _count: number }) =>
    `${x._max.updatedAt?.getTime() ?? 0}-${x._count}`;
  return { needsPerson, toConfirm, toShip, inboxVersion: version(inbox), ordersVersion: version(orders) };
}
