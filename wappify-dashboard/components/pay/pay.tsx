"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Copy, Hourglass, Smartphone } from "lucide-react";
import { formatINR } from "@wappify/core";
import { z } from "zod";
import { copy, QrCode } from "@/components/app/store-link";
import { Bill } from "@/components/brand/bill";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { check, send, useAction } from "@/lib/client";
import type { PublicBill } from "@/lib/queries/bill";
import { utrSchema } from "@/lib/schemas";
import { formatDateTime } from "@/lib/time";
import { upiLink } from "@/lib/upi";

/** Where a WhatsApp payment link lands: the bill, and the shortest way to pay it. */
export function Pay({ bill }: { bill: PublicBill }) {
  const router = useRouter();
  const waiting = bill.state === "claimed" || (bill.state === "due" && Boolean(bill.razorpayUrl));
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => !document.hidden && router.refresh(), 8_000);
    return () => clearInterval(timer);
  }, [waiting, router]);

  const stamp =
    bill.state === "paid"
      ? { text: "Paid", by: bill.confirmedByPerson ? ("person" as const) : ("assistant" as const) }
      : bill.state === "cancelled"
        ? { text: "Cancelled", by: "void" as const }
        : null;

  return (
    <div className="light min-h-dvh bg-canvas text-ink">
      <main className="mx-auto grid max-w-4xl gap-x-16 gap-y-8 px-5 py-8 sm:py-14 md:grid-cols-[20rem_1fr]">
        <div>
          <p className="mb-5 flex items-center gap-2.5 font-bold">
            <span className="flex size-9 items-center justify-center overflow-hidden rounded-full bg-marigold font-display text-lg font-extrabold leading-none text-forest">
              {bill.logo ? <img src={bill.logo} alt="" className="size-full object-cover" /> : <span className="translate-y-[0.06em]">{bill.store[0]?.toUpperCase()}</span>}
            </span>
            {bill.store}
          </p>
          <Bill store={bill.store} number={bill.number} date={formatDateTime(bill.createdAt, bill.timezone)} lines={bill.lines} total={bill.total} stamp={stamp}>
            {stamp && <span className="block h-16" />}
          </Bill>
        </div>
        <div className="md:pt-14">
          {bill.state === "paid" ? (
            <Message icon={<CheckCircle2 className="size-7 text-leaf" aria-hidden />} title="Paid, thank you">
              {bill.store} has your payment. You&rsquo;ll get updates about your order on WhatsApp.
            </Message>
          ) : bill.state === "cancelled" ? (
            <Message title="This bill was cancelled">Please don&rsquo;t pay it. If you still want these, message {bill.store} on WhatsApp for a new bill.</Message>
          ) : bill.state === "claimed" ? (
            <Message icon={<Hourglass className="size-7 text-gold" aria-hidden />} title={`${bill.store} is checking your payment`}>
              They&rsquo;re looking for UTR <span className="font-mono font-medium text-ink">{bill.reference}</span> in their bank. This page and your WhatsApp chat both update when it&rsquo;s confirmed.
            </Message>
          ) : bill.razorpayUrl ? (
            <>
              <h1 className="display text-[2rem]">Pay {formatINR(bill.total)}</h1>
              <p className="mt-3 text-base text-soft">Card, UPI, netbanking or wallet, on Razorpay&rsquo;s secure page.</p>
              <Button asChild size="lg" className="mt-6 w-full sm:w-auto">
                <a href={bill.razorpayUrl}>Continue to pay</a>
              </Button>
            </>
          ) : bill.upiId ? (
            <UpiPay bill={bill} upiId={bill.upiId} onClaimed={() => router.refresh()} />
          ) : (
            <Message title={`Ask ${bill.store} how to pay`}>They haven&rsquo;t set up online payments for this bill. Reply to them on WhatsApp.</Message>
          )}
        </div>
      </main>
      <footer className="flex items-center justify-center gap-1.5 pb-8 text-xs text-faint">
        <LogoMark className="size-4" /> Billed with Wappify
      </footer>
    </div>
  );
}

function Message({ icon, title, children }: { icon?: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div role="status">
      {icon && <div className="mb-4">{icon}</div>}
      <h1 className="display text-[2rem]">{title}</h1>
      <p className="mt-4 max-w-md text-base leading-relaxed text-soft">{children}</p>
    </div>
  );
}

const form = z.object({ reference: utrSchema });

function UpiPay({ bill, upiId, onClaimed }: { bill: PublicBill; upiId: string; onClaimed: () => void }) {
  const { pending, run } = useAction();
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string>();
  const link = upiLink({ id: upiId, payee: bill.store, amount: bill.total, note: `Order ${bill.number}` });

  const claim = async () => {
    const result = check(form, { reference });
    if ("errors" in result) return setError(result.errors.reference);
    setError(undefined);
    if (await run(() => send("POST", `/api/pay/${bill.id}`, result.data))) onClaimed();
  };

  return (
    <>
      <h1 className="display text-[2rem]">Pay {formatINR(bill.total)} by UPI</h1>
      <div className="mt-6 flex items-center gap-6">
        <QrCode value={link} label={`QR code to pay ${formatINR(bill.total)} to ${bill.store}`} className="size-44 shrink-0 max-md:hidden" />
        <div className="min-w-0 flex-1 space-y-3">
          <Button asChild size="lg" className="w-full md:hidden">
            <a href={link}>
              <Smartphone /> Open my UPI app
            </a>
          </Button>
          <p className="text-soft max-md:hidden">Scan with any UPI app. The amount is already filled in.</p>
          <p className="text-soft">
            Or pay this UPI ID:
            <button type="button" onClick={() => void copy(upiId, "UPI ID copied")} className="mt-1 flex max-w-full items-center gap-2 text-left font-mono text-base font-medium text-ink">
              <span className="truncate">{upiId}</span> <Copy className="size-4 shrink-0 text-faint" aria-label="Copy" />
            </button>
          </p>
        </div>
      </div>
      <form
        className="mt-8 border-t border-line pt-7"
        onSubmit={(event) => {
          event.preventDefault();
          void claim();
        }}
      >
        <h2 className="text-base font-bold">Paid? Tell {bill.store} which payment is yours</h2>
        <div className="mt-4 flex flex-wrap items-start gap-3">
          <Field label="UTR number" hint="12 digits, in your UPI app under this payment's details. It may say UPI transaction ID." error={error} className="min-w-60 flex-1">
            {(control) => (
              <Input
                {...control}
                className="num h-12 font-mono text-base"
                inputMode="numeric"
                autoComplete="off"
                maxLength={14}
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="4123 4567 8901"
              />
            )}
          </Field>
          <Button type="submit" size="lg" variant="secondary" className="sm:mt-[1.6875rem] max-sm:w-full" loading={pending}>
            I&rsquo;ve paid
          </Button>
        </div>
      </form>
    </>
  );
}
