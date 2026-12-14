"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck } from "lucide-react";
import { formatINR, PLANS } from "@wappify/core";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardHeader, EmptyState, ViewTabs } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/overlay";
import { check, send, useAction } from "@/lib/client";
import type { AdminOverview, PlanRow } from "@/lib/queries/admin";
import { upiIdSchema } from "@/lib/schemas";
import { formatDate } from "@/lib/time";
import { z } from "zod";

type Action = "approve" | "reject" | "end";

export function Admin({ overview }: { overview: AdminOverview }) {
  const { stores, newStores, plans } = overview;
  const router = useRouter();
  const { run } = useAction();
  const [view, setView] = useState<"live" | "ended">("live");
  const waiting = plans.filter((plan) => plan.toCheck);
  const live = plans.filter((plan) => plan.live);
  const ended = plans.filter((plan) => !plan.live && !plan.toCheck);
  const monthly = live.reduce((sum, plan) => sum + (PLANS[plan.tier].priceInr ?? 0), 0);

  const act = async (plan: PlanRow, action: Action, done: string) => {
    const result = await run(() => send("PATCH", `/api/admin/subscriptions/${plan.id}`, { action }), done);
    router.refresh();
    return Boolean(result);
  };

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
        {[
          ["Stores", stores.toLocaleString("en-IN")],
          ["New in 30 days", newStores.toLocaleString("en-IN")],
          ["On a paid plan", live.length.toLocaleString("en-IN")],
          ["Monthly plan value", formatINR(monthly)],
        ].map(([label, value]) => (
          <div key={label} className="bg-surface px-5 py-4">
            <dt className="text-soft">{label}</dt>
            <dd className="display num mt-2 text-[1.625rem]">{value}</dd>
          </div>
        ))}
      </dl>

      <Card>
        <CardHeader title="Payments to check" description="Find each UTR in the bank statement before you approve it." />
        {waiting.length === 0 ? (
          <EmptyState icon={BadgeCheck} title="Nothing to check" className="py-10" />
        ) : (
          <ul className="divide-y divide-line px-5 pb-2">
            {waiting.map((plan) => (
              <li key={plan.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
                <div className="min-w-44 flex-1">
                  <p className="font-semibold">{plan.store}</p>
                  <p className="text-soft">{plan.owner ?? plan.storeCode}</p>
                </div>
                <div>
                  <p className="font-mono font-medium">{plan.reference}</p>
                  <p className="text-soft">
                    <b className="num font-semibold text-ink">{plan.due !== null && formatINR(plan.due)}</b> for {PLANS[plan.requested ?? plan.tier].name}
                  </p>
                </div>
                <div className="flex gap-2">
                  <ConfirmDialog
                    trigger={
                      <Button variant="secondary" size="sm">
                        Not found
                      </Button>
                    }
                    title={`Turn down ${plan.store}'s payment?`}
                    description="Their request is cleared and they can try again with the right UTR."
                    action="Turn down"
                    onConfirm={() => act(plan, "reject", "Payment turned down")}
                  />
                  <Button size="sm" onClick={() => void act(plan, "approve", `${plan.store} is on ${PLANS[plan.requested ?? plan.tier].name}`)}>
                    Approve
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <Card className="min-w-0">
          <div className="px-5 pt-4">
            <ViewTabs
              label="Plans"
              value={view}
              onChange={setView}
              className="-ml-2"
              views={[
                { value: "live", label: "Live plans", count: live.length },
                { value: "ended", label: "Ended", count: ended.length },
              ]}
            />
          </div>
          <ul className="divide-y divide-line px-5 pb-2 pt-1">
            {(view === "live" ? live : ended).map((plan) => (
              <li key={plan.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3.5">
                <div className="min-w-44 flex-1">
                  <p className="font-semibold">{plan.store}</p>
                  <p className="text-soft">{plan.owner ?? plan.storeCode}</p>
                </div>
                <Badge tone={plan.live ? "leaf" : "neutral"}>{PLANS[plan.tier].name}</Badge>
                <p className="num w-40 text-soft">
                  {plan.method === "UPI" ? "UPI" : "Card"}
                  {plan.renewsAt && `, ${plan.live ? "until" : "ended"} ${formatDate(plan.renewsAt)}`}
                </p>
                {plan.live && (
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" size="sm">
                        End now
                      </Button>
                    }
                    title={`End ${plan.store}'s plan now?`}
                    description={
                      plan.method === "RAZORPAY"
                        ? "They drop to Starter limits immediately. This doesn't stop Razorpay charging them, so cancel the subscription there too."
                        : "They drop to Starter limits immediately."
                    }
                    action="End plan"
                    onConfirm={() => act(plan, "end", "Plan ended")}
                  />
                )}
              </li>
            ))}
            {(view === "live" ? live : ended).length === 0 && <li className="py-8 text-center text-soft">None yet.</li>}
          </ul>
        </Card>
        <PlatformUpi initial={overview.platformUpiId ?? ""} />
      </div>
    </div>
  );
}

const form = z.object({ adminUpiId: upiIdSchema });

function PlatformUpi({ initial }: { initial: string }) {
  const { pending, run } = useAction();
  const [upiId, setUpiId] = useState(initial);
  const [error, setError] = useState<string>();
  const save = async () => {
    const result = check(form, { adminUpiId: upiId });
    if ("errors" in result) return setError(result.errors.adminUpiId);
    setError(undefined);
    await run(() => send("PATCH", "/api/admin/settings", { adminUpiId: upiId }), "Saved");
  };
  return (
    <Card className="p-5">
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Field label="UPI ID for plan payments" hint="Stores pay their plan here. Leave it empty to stop taking UPI." error={error}>
          {(control) => <Input {...control} className="font-mono" value={upiId} onChange={(event) => setUpiId(event.target.value)} autoCapitalize="none" spellCheck={false} />}
        </Field>
        <Button type="submit" loading={pending}>
          Save
        </Button>
      </form>
    </Card>
  );
}
