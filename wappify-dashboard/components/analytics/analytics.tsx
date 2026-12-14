"use client";

import Link from "next/link";
import { BarChart3, Package } from "lucide-react";
import { formatINR } from "@wappify/core";
import { Page } from "@/components/app/page";
import { useLive } from "@/components/app/pulse";
import { BusyHours, busiest, DAYS, hourSpan } from "@/components/charts/busy-hours";
import { Change } from "@/components/charts/change";
import { ChartCard } from "@/components/charts/chart-card";
import { DayBars, Legend, type Series } from "@/components/charts/day-bars";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, ViewTabs } from "@/components/ui/display";
import { useAddress } from "@/lib/client";
import type { Analytics as Data } from "@/lib/queries/analytics";
import { formatDayKey } from "@/lib/time";
import { cn, plural } from "@/lib/utils";
import { PERIODS } from "./periods";

const url = (days: number) => `/api/analytics?days=${days}`;

const sales: Series[] = [{ key: "revenue", label: "Sales", fill: "bg-gold" }];
const replies: Series[] = [
  { key: "assistant", label: "Assistant", fill: "bg-leaf" },
  { key: "people", label: "People", fill: "bg-rani" },
];

/** ₹1.2L on an axis, where there's no room for ₹1,20,000. */
const shortINR = (value: number) =>
  value >= 100_000 ? `₹${+(value / 100_000).toFixed(1)}L` : value >= 1_000 ? `₹${+(value / 1_000).toFixed(1)}K` : `₹${value}`;

export function Analytics({ initial }: { initial: Data }) {
  const address = useAddress();
  const asked = Number(address.get("days"));
  const days = PERIODS.find((period) => period === asked) ?? 30;
  const { data = initial, isValidating } = useLive<Data>(url(days), { key: url(initial.days), data: initial });
  const { totals, previous, handled, daily, topProducts, busy } = data;

  const average = (t: Data["totals"]) => (t.orders ? t.revenue / t.orders : 0);
  const share = handled.chats ? Math.round((handled.byAssistant / handled.chats) * 100) : 0;
  const peak = busiest(busy);
  const bars = daily.map((day) => {
    const title = formatDayKey(day.date);
    return {
      key: day.date,
      title,
      label: days === 7 ? title.split(" ")[0] : title.split(" ").slice(1).join(" "),
      values: { revenue: day.revenue, assistant: day.assistant, people: day.people },
    };
  });
  const quiet = totals.customers === 0 && totals.orders === 0;

  return (
    <Page>
      <PageHeader title="Analytics" description="Money in, and who did the talking.">
        <ViewTabs
          label="Period"
          value={String(days)}
          onChange={(value) => address.set({ days: value }, true)}
          views={PERIODS.map((period) => ({ value: String(period), label: `${period} days` }))}
        />
      </PageHeader>

      {quiet ? (
        <EmptyState
          icon={BarChart3}
          title={`Nothing in the last ${days} days`}
          action={
            <Button asChild>
              <Link href="/settings/whatsapp">Share your WhatsApp link</Link>
            </Button>
          }
        >
          This fills in as customers write and pay.
        </EmptyState>
      ) : (
        <div className={cn("space-y-4 transition-opacity", isValidating && data.days !== days && "opacity-60")}>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
            <Figure label="Sales" value={formatINR(totals.revenue)} now={totals.revenue} before={previous.revenue} />
            <Figure label="Paid orders" value={totals.orders.toLocaleString("en-IN")} now={totals.orders} before={previous.orders} />
            <Figure label="Average order" value={formatINR(Math.round(average(totals)))} now={average(totals)} before={average(previous)} />
            <Figure label="Customers who wrote" value={totals.customers.toLocaleString("en-IN")} now={totals.customers} before={previous.customers} />
          </dl>
          <p className="px-1 text-xs text-soft">Arrows compare with the {days} days before.</p>

          <ChartCard
            title="Sales"
            description="Counted on the day each payment was confirmed."
            table={{
              columns: ["Day", "Sales", "Paid orders"],
              rows: [...daily].reverse().map((day) => [formatDayKey(day.date), formatINR(day.revenue), day.orders]),
            }}
          >
            <DayBars days={bars} series={sales} format={formatINR} axis={shortINR} label="Sales by day" />
          </ChartCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title="Replies sent"
              description={
                handled.chats > 0 ? (
                  <>
                    <b className="num font-semibold text-ink">{share}%</b> of {plural(handled.chats, "chat")} never needed a person.
                  </>
                ) : undefined
              }
              aside={<Legend series={replies} />}
              table={{
                columns: ["Day", "Assistant", "People"],
                rows: [...daily].reverse().map((day) => [formatDayKey(day.date), day.assistant, day.people]),
              }}
            >
              <DayBars days={bars} series={replies} format={(n) => n.toLocaleString("en-IN")} height={180} label="Replies by day" />
            </ChartCard>

            <ChartCard
              title="When customers write"
              description={peak ? `Busiest on ${DAYS[peak.day]}, ${hourSpan(peak.hour)}.` : undefined}
              table={{
                columns: ["Hour", ...DAYS],
                rows: Array.from({ length: 24 }, (_, hour) => [hourSpan(hour), ...busy.map((day) => day[hour])]),
              }}
            >
              <BusyHours grid={busy} />
            </ChartCard>
          </div>

          <ChartCard
            title="Best sellers"
            description="By money taken."
            table={{
              columns: ["Product", "Sold", "Sales"],
              rows: topProducts.map((product) => [product.name, product.quantity, formatINR(product.revenue)]),
            }}
          >
            <BestSellers products={topProducts} />
          </ChartCard>
        </div>
      )}
    </Page>
  );
}

function Figure({ label, value, now, before }: { label: string; value: string; now: number; before: number }) {
  return (
    <div className="bg-surface px-5 py-4">
      <dt className="text-soft">{label}</dt>
      <dd className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="display num text-[1.625rem]">{value}</span>
        <Change now={now} before={before} />
      </dd>
    </div>
  );
}

function BestSellers({ products }: { products: Data["topProducts"] }) {
  if (products.length === 0) return <p className="py-6 text-center text-soft">No paid orders yet.</p>;
  const top = products[0].revenue;
  return (
    <ul className="space-y-3.5">
      {products.map((product) => (
        <li key={product.name} className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sunken text-faint">
            {product.image ? <img src={product.image} alt="" className="size-full object-cover" /> : <Package className="size-4" aria-hidden />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex justify-between gap-4">
              <span className="truncate font-semibold">{product.name}</span>
              <span className="num shrink-0">
                <span className="mr-3 text-soft">{product.quantity.toLocaleString("en-IN")} sold</span>
                <b className="font-bold">{formatINR(product.revenue)}</b>
              </span>
            </p>
            <div className="mt-1.5 h-2 rounded-r bg-gold" style={{ width: `${Math.max(1, (product.revenue / top) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
