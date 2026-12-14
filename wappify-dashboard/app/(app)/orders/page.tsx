import type { Metadata } from "next";
import { Orders } from "@/components/orders/orders";
import { requireStore } from "@/lib/auth";
import { getOrder, listOrders, type OrderView } from "@/lib/queries/orders";
import { one } from "@/lib/utils";

export const metadata: Metadata = { title: "Orders" };

const views: OrderView[] = ["all", "to-confirm", "to-ship", "shipped", "unpaid", "delivered", "cancelled"];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const { org } = await requireStore();
  const query = await searchParams;
  const view = views.find((v) => v === one(query.view)) ?? "all";
  const id = one(query.order);
  const [list, order] = await Promise.all([listOrders(org.id, { view }), id ? getOrder(org.id, id) : null]);
  return <Orders initial={{ view, list, order }} />;
}
