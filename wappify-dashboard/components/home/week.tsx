"use client";

import Link from "next/link";
import { formatINR } from "@wappify/core";
import { Change } from "@/components/charts/change";
import { DayBars } from "@/components/charts/day-bars";
import { Card } from "@/components/ui/display";
import type { Analytics } from "@/lib/queries/analytics";
import { formatDayKey } from "@/lib/time";
import { plural } from "@/lib/utils";

/** Seven days of sales, and how much of the talking the assistant did. */
export function Week({ week }: { week: Analytics }) {
  const { totals, previous, handled } = week;
  const share = handled.chats ? Math.round((handled.byAssistant / handled.chats) * 100) : 0;
  return (
    <Card>
      <div className="px-5 pt-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Last 7 days</h2>
          <Link href="/analytics" className="text-xs font-semibold text-soft underline-offset-2 hover:text-ink hover:underline">
            More
          </Link>
        </div>
        <p className="mt-3 flex items-baseline gap-2">
          <span className="display num text-[2rem]">{formatINR(totals.revenue)}</span>
          <Change now={totals.revenue} before={previous.revenue} />
        </p>
        <p className="mt-1.5 text-soft">
          from {plural(totals.orders, "paid order")}
          {previous.revenue > 0 && <>, against {formatINR(previous.revenue)} the week before</>}
        </p>
      </div>
      <div className="px-5 pb-3 pt-5">
        <DayBars
          bare
          height={96}
          label="Sales for the last 7 days"
          format={formatINR}
          series={[{ key: "revenue", label: "Sales", fill: "bg-gold" }]}
          days={week.daily.map((d) => {
            const title = formatDayKey(d.date);
            return { key: d.date, label: title.split(" ")[0], title, values: { revenue: d.revenue } };
          })}
        />
      </div>
      {handled.chats > 0 && (
        <div className="border-t border-line px-5 py-4">
          <p className="text-soft">
            The assistant finished <b className="num font-bold text-ink">{handled.byAssistant}</b> of{" "}
            <b className="num font-bold text-ink">{plural(handled.chats, "chat")}</b> without a person.
          </p>
          <div className="mt-2.5 flex h-2 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`${share}% by the assistant, ${100 - share}% needed a person`}>
            <span className="bg-leaf" style={{ width: `${share}%` }} />
            <span className="flex-1 bg-rani" />
          </div>
          <p className="mt-2 flex justify-between text-xs font-medium text-soft">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-leaf" aria-hidden /> Assistant {share}%
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-rani" aria-hidden /> People {100 - share}%
            </span>
          </p>
        </div>
      )}
    </Card>
  );
}
