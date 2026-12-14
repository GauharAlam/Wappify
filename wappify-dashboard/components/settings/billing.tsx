"use client";

import { useState } from "react";
import { Check, CreditCard } from "lucide-react";
import { formatINR, PLANS, type PlanTierKey } from "@wappify/core";
import { Time, useStore } from "@/components/app/store-context";
import { copy, QrCode } from "@/components/app/store-link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form";
import { ConfirmDialog, Dialog, DialogContent } from "@/components/ui/overlay";
import { check, send, useAction } from "@/lib/client";
import { SALES_EMAIL } from "@/lib/contact";
import type { Billing as BillingData } from "@/lib/queries/store";
import type { CampaignUsage } from "@/lib/queries/campaigns";
import { utrSchema } from "@/lib/schemas";
import { upiLink } from "@/lib/upi";
import { cn } from "@/lib/utils";
import { z } from "zod";
import { Section } from "./section";

type PaidTier = Exclude<PlanTierKey, "ENTERPRISE">;

export function Billing({ initial, usage }: { initial: BillingData; usage: CampaignUsage }) {
  const [billing, setBilling] = useState(initial);
  const [buying, setBuying] = useState<PaidTier | null>(null);
  const { subscription } = billing;
  const current = subscription?.live ? subscription.tier : null;
  const canPay = billing.cardsEnabled || Boolean(billing.platformUpiId);

  return (
    <>
      <Section title="Your plan">
        <Status billing={billing} onChange={setBilling} />
        <div className="mt-5">
          <p className="flex justify-between text-soft">
            <span>Campaign messages this month</span>
            <span className="num font-medium text-ink">
              {usage.used.toLocaleString("en-IN")}
              {usage.limit !== null && ` of ${usage.limit.toLocaleString("en-IN")}`}
            </span>
          </p>
          {usage.limit !== null && (
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-sunken">
              <div className="h-full rounded-full bg-leaf" style={{ width: `${Math.min(100, (usage.used / usage.limit) * 100)}%` }} />
            </div>
          )}
        </div>
      </Section>

      <Section title="Plans" description="Paid monthly, stop whenever you like. What customers pay you never passes through us.">
        <div className="grid gap-4 lg:grid-cols-3">
          {Object.values(PLANS).map((plan) => (
            <div key={plan.tier} className={cn("flex flex-col rounded-xl border p-5", current === plan.tier ? "border-primary" : "border-line")}>
              <p className="flex items-center justify-between font-bold">
                {plan.name}
                {current === plan.tier && <Badge tone="leaf">Current</Badge>}
              </p>
              <p className="mt-3">
                <span className="display num text-2xl">{plan.priceInr === null ? "Let's talk" : formatINR(plan.priceInr)}</span>
                {plan.priceInr !== null && <span className="text-soft"> a month</span>}
              </p>
              <ul className="mb-5 mt-4 space-y-2 text-soft">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-leaf" aria-hidden /> {feature}
                  </li>
                ))}
              </ul>
              {plan.tier === "ENTERPRISE" || !canPay ? (
                <Button asChild variant="secondary" className="mt-auto">
                  <a href={`mailto:${SALES_EMAIL}?subject=${encodeURIComponent(`Wappify ${plan.name}`)}`}>Email us</a>
                </Button>
              ) : (
                <Button variant={current === plan.tier ? "secondary" : "primary"} className="mt-auto" onClick={() => setBuying(plan.tier as PaidTier)}>
                  {current === plan.tier ? "Renew" : `Choose ${plan.name}`}
                </Button>
              )}
            </div>
          ))}
        </div>
      </Section>

      <Dialog open={buying !== null} onOpenChange={(open) => !open && setBuying(null)}>
        {buying && (
          <Pay
            tier={buying}
            billing={billing}
            onPaid={(next) => {
              setBilling(next);
              setBuying(null);
            }}
          />
        )}
      </Dialog>
    </>
  );
}

function Status({ billing, onChange }: { billing: BillingData; onChange: (billing: BillingData) => void }) {
  const { subscription } = billing;
  const { run } = useAction();
  if (!subscription) {
    return <p className="text-soft">You haven&rsquo;t chosen a plan yet. You can use everything, with the Starter limit on campaign messages.</p>;
  }
  const { live, status, requested, tier, renewsAt, method, reference } = subscription;
  const cancelled = status === "CANCELLED";
  const running = live && !cancelled;
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-line p-5">
      <div>
        <p className="display text-xl">{live ? PLANS[tier].name : "No active plan"}</p>
        <p className="mt-1.5 text-soft">
          {live && renewsAt ? (
            <>
              {cancelled ? "Ends" : method === "UPI" ? "Paid until" : "Renews"} <Time at={renewsAt} as="date" className="font-medium text-ink" />
              {cancelled && ", and won't renew"}
            </>
          ) : live ? (
            "Active"
          ) : renewsAt ? (
            <>
              Ended <Time at={renewsAt} as="date" />
            </>
          ) : (
            "Choose one below to start."
          )}
        </p>
        {requested && status === "PENDING" && (
          <p className="mt-3">
            <Badge tone="gold">Checking your payment</Badge>
            <span className="mt-1.5 block text-soft">
              {PLANS[requested].name} starts once we&rsquo;ve matched UTR <span className="font-mono text-ink">{reference}</span> with our bank.
            </span>
          </p>
        )}
        {requested && status === "CREATED" && (
          <p className="mt-3 text-soft">Your {PLANS[requested].name} payment isn&rsquo;t finished. Choose it again below to carry on.</p>
        )}
      </div>
      {running && (
        <ConfirmDialog
          trigger={
            <Button variant="ghost" size="sm">
              Cancel plan
            </Button>
          }
          title={`Cancel ${PLANS[tier].name}?`}
          description={
            renewsAt ? (
              <>
                You keep it until <Time at={renewsAt} as="date" className="font-semibold text-ink" />. Your chats, customers and orders stay.
              </>
            ) : (
              "Your chats, customers and orders stay."
            )
          }
          action="Cancel plan"
          onConfirm={async () => {
            const done = await run(() => send<BillingData>("POST", "/api/billing/cancel"), "Plan cancelled");
            if (done) onChange(done.value);
            return Boolean(done);
          }}
        />
      )}
    </div>
  );
}

const utrForm = z.object({ reference: utrSchema });

function Pay({ tier, billing, onPaid }: { tier: PaidTier; billing: BillingData; onPaid: (billing: BillingData) => void }) {
  const { org } = useStore();
  const { pending, run } = useAction();
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string>();
  const plan = PLANS[tier];
  const amount = plan.priceInr!;
  const upi = billing.platformUpiId && upiLink({ id: billing.platformUpiId, payee: "Wappify", amount, note: `Wappify ${plan.name} ${org.storeCode}` });

  const byCard = async () => {
    const started = await run(() => send<{ checkoutUrl: string }>("POST", "/api/billing/subscribe", { tier }));
    if (started) window.location.assign(started.value.checkoutUrl);
  };
  const byUpi = async () => {
    const result = check(utrForm, { reference });
    if ("errors" in result) return setError(result.errors.reference);
    const sent = await run(() => send<BillingData>("POST", "/api/billing/upi", { tier, reference }), "Thanks. We'll check it and switch you on");
    if (sent) onPaid(sent.value);
  };

  return (
    <DialogContent title={`${plan.name}, ${formatINR(amount)} a month`} description={plan.tagline}>
      {billing.cardsEnabled && (
        <Button size="lg" className="w-full" loading={pending} onClick={byCard}>
          <CreditCard /> Pay by card or UPI Autopay
        </Button>
      )}
      {upi && (
        <div className={cn(billing.cardsEnabled && "mt-6 border-t border-line pt-6")}>
          <p className="font-semibold">{billing.cardsEnabled ? "Or pay one month by UPI" : "Pay one month by UPI"}</p>
          <div className="mt-4 flex gap-5">
            <QrCode value={upi} label={`QR code to pay ${formatINR(amount)} by UPI`} className="size-36 shrink-0 max-sm:hidden" />
            <div className="min-w-0 flex-1 space-y-3">
              <p className="text-soft">
                Pay <b className="num font-semibold text-ink">{formatINR(amount)}</b> to{" "}
                <button type="button" onClick={() => void copy(billing.platformUpiId!, "UPI ID copied")} className="break-all font-mono font-medium text-ink underline decoration-dotted underline-offset-4">
                  {billing.platformUpiId}
                </button>
              </p>
              <Button asChild variant="secondary" className="w-full sm:hidden">
                <a href={upi}>Open a UPI app</a>
              </Button>
              <form
                className="space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void byUpi();
                }}
              >
                <Field label="Then enter the UTR" hint="The 12-digit number in the payment's details." error={error}>
                  {(control) => <Input {...control} className="num font-mono" inputMode="numeric" maxLength={14} value={reference} onChange={(event) => setReference(event.target.value)} placeholder="4123 4567 8901" />}
                </Field>
                <Button type="submit" variant={billing.cardsEnabled ? "secondary" : "primary"} loading={pending}>
                  I&rsquo;ve paid
                </Button>
              </form>
            </div>
          </div>
        </div>
      )}
    </DialogContent>
  );
}
