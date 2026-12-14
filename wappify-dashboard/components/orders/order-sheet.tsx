"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, MessageCircle, PackageCheck, Truck } from "lucide-react";
import { toast } from "sonner";
import { formatINR } from "@wappify/core";
import { useLive } from "@/components/app/pulse";
import { Time, useStore } from "@/components/app/store-context";
import { Bill } from "@/components/brand/bill";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/display";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { ConfirmDialog, SheetContent } from "@/components/ui/overlay";
import { send, useAction } from "@/lib/client";
import type { OrderRow } from "@/lib/queries/orders";
import { cn } from "@/lib/utils";
import { OrderStatus } from "./status";

interface Saved {
  order: OrderRow;
  notice: { notified: boolean; reason?: string } | null;
}

export const billStamp = (order: OrderRow) => {
  if (order.status === "CANCELLED") return { text: "Cancelled", by: "void" as const };
  if (order.status === "PENDING") return null;
  // Razorpay confirms its own payments. UPI and cash are confirmed by someone at the store.
  return { text: "Paid", by: order.paymentMethod === "RAZORPAY" ? ("assistant" as const) : ("person" as const) };
};

export function OrderSheet({ id, known, onChanged }: { id: string; known: OrderRow | null; onChanged: () => void }) {
  const { org } = useStore();
  const { data: order = known, error, mutate } = useLive<OrderRow>(`/api/orders/${id}`, known ? { key: `/api/orders/${id}`, data: known } : undefined);

  if (!order) {
    return (
      <SheetContent title="Order">
        {error ? <EmptyState icon={PackageCheck} title="We couldn't open this order">{error.message}</EmptyState> : <Skeleton className="h-96" />}
      </SheetContent>
    );
  }
  const saved = (result: Saved) => {
    void mutate(result.order, { revalidate: false });
    onChanged();
    // The order is saved either way, so say it when the customer didn't hear about it.
    if (result.notice && !result.notice.notified) toast.warning(`${order.customer.name} wasn't messaged. ${result.notice.reason ?? ""}`.trim());
  };

  return (
    <SheetContent title={<span className="flex items-center gap-2.5">#{order.number} <OrderStatus order={order} /></span>}>
      <NextStep order={order} onSaved={saved} />
      <Bill
        className="mx-auto my-6 max-w-72"
        store={org.name}
        number={order.number}
        date={<Time at={order.createdAt} as="date" />}
        lines={order.items}
        total={order.total}
        stamp={billStamp(order)}
      />
      <Customer order={order} />
      <Timeline order={order} />
      <CancelOrder order={order} onSaved={saved} />
    </SheetContent>
  );
}

function useOrderChange(order: OrderRow, onSaved: (result: Saved) => void) {
  const { pending, run } = useAction();
  const change = async (body: Record<string, unknown>, success: string) => {
    const result = await run(() => send<Saved>("PATCH", `/api/orders/${order.id}`, body), success);
    if (result) onSaved(result.value);
    return Boolean(result);
  };
  return { pending, change };
}

/** The one thing this order needs next, at the top, ready to do. */
function NextStep({ order, onSaved }: { order: OrderRow; onSaved: (result: Saved) => void }) {
  const { isManager } = useStore();
  const { pending, change } = useOrderChange(order, onSaved);
  const [notify, setNotify] = useState(true);
  const [tracking, setTracking] = useState("");
  const first = order.customer.name.split(" ")[0];

  const tell = (
    <label className="flex cursor-pointer items-center gap-2.5 text-soft">
      <Checkbox checked={notify} onCheckedChange={(on) => setNotify(on === true)} /> Tell {first} on WhatsApp
    </label>
  );

  if (order.status === "PENDING" && order.claimedAt) {
    return (
      <Panel tone="gold" title={`${first} says they paid ${formatINR(order.total)}`}>
        <p className="text-soft">Look for this reference in your bank or UPI app, then confirm.</p>
        <CopyLine label="UTR" value={order.paymentReference ?? ""} />
        {isManager ? (
          <>
            {tell}
            <div className="flex flex-wrap gap-2">
              <Button loading={pending} onClick={() => change({ action: "confirm-payment", notify }, "Payment confirmed")}>
                <Check /> It&rsquo;s there, confirm
              </Button>
              <ConfirmDialog
                trigger={<Button variant="secondary">I can&rsquo;t find it</Button>}
                title="Mark this payment as not found?"
                description={`The bill goes back to unpaid, and ${first} can enter a different reference. Nothing is sent to them, so you may want to write to them too.`}
                action="Mark as not found"
                onConfirm={() => change({ action: "reject-payment" }, "Back to unpaid")}
              />
            </div>
          </>
        ) : (
          <p className="font-medium">An owner or admin needs to confirm this.</p>
        )}
      </Panel>
    );
  }
  if (order.status === "PENDING") {
    return (
      <Panel title="Waiting for payment">
        {order.paymentUrl && <CopyLine label="Payment link" value={order.paymentUrl} link />}
        {isManager && (
          <>
            <p className="text-soft">Paid in cash or some other way?</p>
            {tell}
            <Button variant="secondary" loading={pending} onClick={() => change({ action: "confirm-payment", notify }, "Marked as paid")}>
              <Check /> Mark as paid
            </Button>
          </>
        )}
      </Panel>
    );
  }
  if (order.status === "PAID") {
    return (
      <Panel tone="leaf" title="Paid. Ready to ship">
        <Field label="Tracking link" hint="Optional. It's included in the message.">
          {(control) => <Input {...control} type="url" inputMode="url" value={tracking} onChange={(event) => setTracking(event.target.value)} placeholder="https://" />}
        </Field>
        {tell}
        <Button loading={pending} onClick={() => change({ action: "ship", trackingUrl: tracking.trim(), notify }, "Marked as shipped")}>
          <Truck /> Mark as shipped
        </Button>
      </Panel>
    );
  }
  if (order.status === "SHIPPED") {
    return (
      <Panel title="On its way">
        {order.trackingUrl && <CopyLine label="Tracking" value={order.trackingUrl} link />}
        {tell}
        <Button loading={pending} onClick={() => change({ action: "deliver", notify }, "Marked as delivered")}>
          <PackageCheck /> Mark as delivered
        </Button>
      </Panel>
    );
  }
  return null;
}

function Panel({ tone = "plain", title, children }: { tone?: "plain" | "gold" | "leaf"; title: string; children: React.ReactNode }) {
  return (
    <section className={cn("space-y-3.5 rounded-xl p-4", { plain: "bg-canvas", gold: "bg-gold-tint/60 ring-1 ring-inset ring-gold/30", leaf: "bg-leaf-tint/70" }[tone])}>
      <h3 className="text-base font-bold">{title}</h3>
      {children}
    </section>
  );
}

function CopyLine({ label, value, link }: { label: string; value: string; link?: boolean }) {
  return (
    <div className="flex items-center gap-1 rounded-lg border border-line-strong bg-surface py-1 pl-3 pr-1">
      <span className="shrink-0 text-xs font-semibold text-soft">{label}</span>
      <span className="min-w-0 flex-1 truncate px-2 font-mono text-xs">{value}</span>
      {link && (
        <Button asChild variant="ghost" size="icon-sm">
          <a href={value} target="_blank" rel="noreferrer" aria-label={`Open ${label.toLowerCase()}`}>
            <ExternalLink />
          </a>
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Copy ${label.toLowerCase()}`}
        onClick={() => void navigator.clipboard.writeText(value).then(() => toast.success("Copied"))}
      >
        <Copy />
      </Button>
    </div>
  );
}

function Customer({ order }: { order: OrderRow }) {
  const { customer } = order;
  return (
    <div className="flex items-center gap-3 border-t border-line py-4">
      <div className="min-w-0 flex-1">
        <Link href={`/contacts?customer=${customer.id}`} className="font-semibold hover:underline">
          {customer.name}
        </Link>
        <p className="num text-soft">{customer.phone}</p>
      </div>
      {customer.conversationId && (
        <Button asChild variant="secondary" size="sm">
          <Link href={`/inbox?chat=${customer.conversationId}`}>
            <MessageCircle /> Open chat
          </Link>
        </Button>
      )}
    </div>
  );
}

const methods = { RAZORPAY: "Razorpay", UPI: "UPI", MANUAL: "confirmed by hand" };

function Timeline({ order }: { order: OrderRow }) {
  const steps = [
    { label: "Bill sent", at: order.createdAt },
    { label: "Customer said they paid", at: order.status === "PENDING" ? order.claimedAt : null },
    {
      label: `Paid${order.paymentMethod ? `, ${methods[order.paymentMethod]}` : ""}`,
      at: order.paidAt,
      detail: order.paymentReference ?? order.razorpayPaymentId,
    },
    { label: "Shipped", at: order.shippedAt },
    { label: "Delivered", at: order.deliveredAt },
    { label: "Cancelled", at: order.cancelledAt },
  ].filter((step) => step.at);
  return (
    <ol className="space-y-3 border-t border-line py-4">
      {steps.map((step) => (
        <li key={step.label} className="flex gap-3">
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-line-strong" aria-hidden />
          <span className="min-w-0 flex-1">
            {step.label}
            {step.detail && <span className="block truncate font-mono text-xs text-faint">{step.detail}</span>}
          </span>
          <Time at={step.at!} as="datetime" className="shrink-0 text-soft" />
        </li>
      ))}
    </ol>
  );
}

function CancelOrder({ order, onSaved }: { order: OrderRow; onSaved: (result: Saved) => void }) {
  const { change } = useOrderChange(order, onSaved);
  const [notify, setNotify] = useState(true);
  if (order.status !== "PENDING" && order.status !== "PAID") return null;
  const paid = order.status === "PAID";
  const first = order.customer.name.split(" ")[0];
  return (
    <div className="border-t border-line pt-4">
      <ConfirmDialog
        trigger={
          <Button variant="ghost" size="sm" className="-ml-3 text-danger-ink hover:bg-danger-tint hover:text-danger-ink">
            Cancel order
          </Button>
        }
        title="Cancel this order?"
        description={
          <>
            {paid
              ? `The items go back into stock. Wappify doesn't move money, so refund ${first} ${formatINR(order.total)} yourself.`
              : "The payment link stops working."}
            <label className="mt-4 flex cursor-pointer items-center gap-2.5">
              <Checkbox checked={notify} onCheckedChange={(on) => setNotify(on === true)} /> Tell {first} on WhatsApp
            </label>
          </>
        }
        action="Cancel order"
        onConfirm={() => change({ action: "cancel", notify }, "Order cancelled")}
      />
    </div>
  );
}
