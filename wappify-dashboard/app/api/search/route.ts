import { prisma } from "@wappify/db";
import { formatINR } from "@wappify/core";
import { api } from "@/lib/api";
import { listContacts } from "@/lib/queries/contacts";
import { listOrders } from "@/lib/queries/orders";

export interface SearchResult {
  kind: "customer" | "order" | "product";
  id: string;
  title: string;
  detail: string;
  href: string;
}

export const GET = api({}, async ({ session, query }): Promise<SearchResult[]> => {
  const text = query.get("q")?.trim();
  if (!text) return [];
  const orgId = session.org.id;
  const [{ contacts }, { orders }, products] = await Promise.all([
    listContacts(orgId, { view: "all", search: text, take: 5 }),
    listOrders(orgId, { view: "all", search: text, take: 5 }),
    prisma.product.findMany({ where: { orgId, name: { contains: text, mode: "insensitive" } }, take: 5 }),
  ]);
  return [
    ...contacts.map((c) => ({
      kind: "customer" as const,
      id: c.id,
      title: c.name,
      detail: c.phone,
      href: c.conversationId ? `/inbox?chat=${c.conversationId}` : `/contacts?customer=${c.id}`,
    })),
    ...orders.map((o) => ({
      kind: "order" as const,
      id: o.id,
      title: `#${o.number} · ${o.customer.name}`,
      detail: `${formatINR(o.total)} · ${o.status.toLowerCase()}`,
      href: `/orders?order=${o.id}`,
    })),
    ...products.map((p) => ({
      kind: "product" as const,
      id: p.id,
      title: p.name,
      detail: `${formatINR(Number(p.price))} · ${p.stock} in stock`,
      href: `/products?product=${p.id}`,
    })),
  ];
});
