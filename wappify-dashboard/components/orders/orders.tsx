"use client";

import { useState } from "react";
import { ReceiptIndianRupee } from "lucide-react";
import { formatINR } from "@wappify/core";
import { Page } from "@/components/app/page";
import { useLive } from "@/components/app/pulse";
import { Time } from "@/components/app/store-context";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, Skeleton, ViewTabs } from "@/components/ui/display";
import { SearchInput } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { useAddress } from "@/lib/client";
import type { OrderList, OrderRow, OrderView } from "@/lib/queries/orders";
import { cn, plural } from "@/lib/utils";
import { OrderSheet } from "./order-sheet";
import { OrderStatus } from "./status";

const views: { value: OrderView; label: string; tone?: "gold" }[] = [
  { value: "all", label: "All" },
  { value: "to-confirm", label: "Check payment", tone: "gold" },
  { value: "to-ship", label: "Ready to ship", tone: "gold" },
  { value: "shipped", label: "Shipped" },
  { value: "unpaid", label: "Unpaid" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

const empty: Record<OrderView, [title: string, text: string]> = {
  all: ["No orders yet", "When a customer checks out on WhatsApp, their bill lands here."],
  "to-confirm": ["No payments to check", "When someone pays by UPI and sends their reference, you'll see it here."],
  "to-ship": ["Nothing to ship", "Paid orders wait here until you send them out."],
  shipped: ["Nothing on the way", "Orders you've shipped stay here until they're delivered."],
  unpaid: ["No unpaid bills", "Bills you've sent that haven't been paid show up here."],
  delivered: ["No deliveries yet", "Mark a shipped order as delivered and it moves here."],
  cancelled: ["No cancelled orders", "Long may it last."],
};

const PAGE = 50;

export function Orders({ initial }: { initial: { view: OrderView; list: OrderList; order: OrderRow | null } }) {
  const address = useAddress();
  const view = views.find((v) => v.value === address.get("view"))?.value ?? "all";
  const opened = address.get("order");
  const [search, setSearch] = useState("");
  const [take, setTake] = useState(PAGE);

  const key = (name: string, text = "", size = PAGE) =>
    `/api/orders?${new URLSearchParams({ view: name, ...(text ? { search: text } : {}), ...(size > PAGE ? { take: String(size) } : {}) })}`;
  const { data, mutate } = useLive<OrderList>(key(view, search, take), { key: key(initial.view), data: initial.list });
  const known = data?.orders.find((o) => o.id === opened) ?? (initial.order?.id === opened ? initial.order : null);

  return (
    <Page>
      <PageHeader title="Orders" description="Every bill, from sent to delivered.">
        <SearchInput placeholder="Bill number, name or UTR" onSearch={setSearch} className="w-full sm:w-72" />
      </PageHeader>
      <ViewTabs
        label="Which orders to show"
        className="mb-4"
        value={view}
        onChange={(next) => {
          setTake(PAGE);
          address.set({ view: next === "all" ? null : next });
        }}
        views={views.map((v) => ({ ...v, count: data?.counts[v.value] }))}
      />

      {!data ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : data.orders.length === 0 ? (
        <EmptyState icon={ReceiptIndianRupee} title={search ? "No matching orders" : empty[view][0]}>
          {search ? "Try the customer's name, or the first few characters of the bill number." : empty[view][1]}
        </EmptyState>
      ) : (
        <>
          <OrderTable orders={data.orders} onOpen={(id) => address.set({ order: id })} />
          {data.hasMore && (
            <div className="pt-4 text-center">
              <Button variant="secondary" size="sm" onClick={() => setTake(take + PAGE)}>
                Show more
              </Button>
            </div>
          )}
        </>
      )}

      <Dialog open={Boolean(opened)} onOpenChange={(open) => !open && address.set({ order: null })}>
        {opened && <OrderSheet key={opened} id={opened} known={known} onChanged={() => void mutate()} />}
      </Dialog>
    </Page>
  );
}

function OrderTable({ orders, onOpen }: { orders: OrderRow[]; onOpen: (id: string) => void }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <table className="w-full text-left">
        <thead className="border-b border-line bg-canvas/60 text-xs text-soft max-md:sr-only">
          <tr>
            <th className="py-2.5 pl-4 font-semibold">Customer</th>
            <th className="py-2.5 font-semibold">Items</th>
            <th className="py-2.5 font-semibold">Status</th>
            <th className="py-2.5 font-semibold">Placed</th>
            <th className="py-2.5 pr-4 text-right font-semibold">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {orders.map((order) => (
            <tr
              key={order.id}
              onClick={() => onOpen(order.id)}
              className="cursor-pointer transition-colors hover:bg-canvas/60 max-md:grid max-md:grid-cols-[1fr_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:p-4"
            >
              <td className="md:py-3 md:pl-4">
                <button type="button" className="block text-left font-semibold hover:underline" onClick={() => onOpen(order.id)}>
                  {order.customer.name}
                </button>
                <span className="block font-mono text-xs text-faint">#{order.number}</span>
              </td>
              <td className="max-md:order-3 md:max-w-72 md:py-3 md:pr-4">
                <span className="flex items-center gap-2.5">
                  <Thumbs order={order} />
                  <span className="min-w-0 truncate text-soft">
                    {order.items[0]?.name}
                    {order.items.length > 1 && ` + ${plural(order.items.length - 1, "more", "more")}`}
                  </span>
                </span>
              </td>
              <td className="max-md:order-4 max-md:text-right md:py-3">
                <OrderStatus order={order} />
              </td>
              <td className="text-soft max-md:hidden md:py-3">
                <Time at={order.createdAt} as="datetime" />
              </td>
              <td className={cn("num text-right font-semibold max-md:order-2 md:py-3 md:pr-4", order.status === "CANCELLED" && "text-faint line-through")}>
                {formatINR(order.total)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Thumbs({ order }: { order: OrderRow }) {
  return (
    <span className="flex shrink-0 -space-x-2.5 max-md:hidden">
      {order.items.slice(0, 3).map((item, i) => (
        <span key={i} className="size-9 overflow-hidden rounded-lg bg-sunken ring-2 ring-surface">
          {item.image && <img src={item.image} alt="" className="size-full object-cover" />}
        </span>
      ))}
    </span>
  );
}
