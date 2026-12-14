"use client";

import Link from "next/link";
import { ArrowRight, PackageCheck, ScanSearch, Sparkles, UserRound, type LucideIcon } from "lucide-react";
import { formatINR } from "@wappify/core";
import { useLive } from "@/components/app/pulse";
import { Time } from "@/components/app/store-context";
import { Card } from "@/components/ui/display";
import type { ThreadSummary } from "@/lib/queries/inbox";
import type { OrderList } from "@/lib/queries/orders";
import { cn } from "@/lib/utils";

export interface QueueData {
  waiting: { threads: ThreadSummary[]; hasMore: boolean };
  toConfirm: OrderList;
  toShip: OrderList;
}

export const queueKeys = {
  waiting: "/api/inbox?view=needs-person",
  toConfirm: "/api/orders?view=to-confirm",
  toShip: "/api/orders?view=to-ship",
};

const SHOWN = 4;

/** Everything that's stuck until a person does something, most urgent first. */
export function Queue({ initial }: { initial: QueueData }) {
  const { data: waiting = initial.waiting } = useLive<QueueData["waiting"]>(queueKeys.waiting, { key: queueKeys.waiting, data: initial.waiting });
  const { data: toConfirm = initial.toConfirm } = useLive<OrderList>(queueKeys.toConfirm, { key: queueKeys.toConfirm, data: initial.toConfirm });
  const { data: toShip = initial.toShip } = useLive<OrderList>(queueKeys.toShip, { key: queueKeys.toShip, data: initial.toShip });

  if (waiting.threads.length + toConfirm.orders.length + toShip.orders.length === 0) {
    return (
      <Card className="flex flex-col items-center px-6 py-16 text-center">
        <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-leaf-tint text-leaf-ink">
          <Sparkles className="size-5" aria-hidden />
        </span>
        <p className="text-base font-bold">Nothing needs you right now</p>
        <p className="mt-1 max-w-sm text-soft">
          The assistant is answering customers. If it&rsquo;s unsure, or someone asks for a person, the chat turns up here.
        </p>
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      <Group
        tone="rani"
        icon={UserRound}
        title="Waiting for a person"
        href="/inbox?view=needs-person"
        more={waiting.threads.length > SHOWN || waiting.hasMore}
        items={waiting.threads.slice(0, SHOWN).map((thread) => ({
          key: thread.id,
          href: `/inbox?chat=${thread.id}`,
          title: thread.name,
          detail: thread.preview,
          note: thread.assignee ? `With ${thread.assignee.name.split(" ")[0]}` : thread.reason,
          end: thread.waitingSince && <Time at={thread.waitingSince} />,
        }))}
      />
      <Group
        tone="gold"
        icon={ScanSearch}
        title="Check these payments"
        href="/orders?view=to-confirm"
        more={toConfirm.orders.length > SHOWN}
        items={toConfirm.orders.slice(0, SHOWN).map((order) => ({
          key: order.id,
          href: `/orders?view=to-confirm&order=${order.id}`,
          title: order.customer.name,
          detail: `UTR ${order.paymentReference ?? "not given"}`,
          mono: true,
          end: <b className="num text-sm font-bold text-ink">{formatINR(order.total)}</b>,
        }))}
      />
      <Group
        tone="leaf"
        icon={PackageCheck}
        title="Paid, ready to ship"
        href="/orders?view=to-ship"
        more={toShip.orders.length > SHOWN}
        items={toShip.orders.slice(0, SHOWN).map((order) => ({
          key: order.id,
          href: `/orders?view=to-ship&order=${order.id}`,
          title: order.customer.name,
          detail: order.items.map((item) => `${item.quantity} × ${item.name}`).join(", "),
          end: <b className="num text-sm font-bold text-ink">{formatINR(order.total)}</b>,
        }))}
      />
    </div>
  );
}

interface Item {
  key: string;
  href: string;
  title: string;
  detail: string;
  mono?: boolean;
  note?: string | null;
  end?: React.ReactNode;
}

function Group({ tone, icon: Icon, title, href, more, items }: { tone: "rani" | "gold" | "leaf"; icon: LucideIcon; title: string; href: string; more: boolean; items: Item[] }) {
  if (items.length === 0) return null;
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2.5 px-5 pb-1 pt-4">
        <span
          className={cn(
            "flex size-7 items-center justify-center rounded-full",
            { rani: "bg-rani-tint text-rani-ink", gold: "bg-gold-tint text-gold-ink", leaf: "bg-leaf-tint text-leaf-ink" }[tone],
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
        <h2 className="flex-1 font-bold">{title}</h2>
        {more && (
          <Link href={href} className="text-xs font-semibold text-soft underline-offset-2 hover:text-ink hover:underline">
            See all
          </Link>
        )}
      </div>
      <ul className="p-2">
        {items.map((item) => (
          <li key={item.key}>
            <Link href={item.href} className="group flex items-center gap-4 rounded-lg px-3 py-2.5 transition-colors hover:bg-canvas">
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="shrink-0 font-semibold">{item.title}</span>
                  {item.note && <span className="min-w-0 truncate text-xs font-medium text-rani-ink">{item.note}</span>}
                </span>
                <span className={cn("block truncate text-soft", item.mono && "font-mono text-xs")}>{item.detail}</span>
              </span>
              <span className="num shrink-0 text-xs font-medium text-soft">{item.end}</span>
              <ArrowRight className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
