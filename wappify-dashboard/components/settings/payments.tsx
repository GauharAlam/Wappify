"use client";

import { useState } from "react";
import { Copy, QrCode as QrIcon } from "lucide-react";
import { copy, QrCode } from "@/components/app/store-link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/overlay";
import { check } from "@/lib/client";
import type { StoreSettings } from "@/lib/queries/store";
import { razorpaySchema } from "@/lib/schemas";
import { upiLink } from "@/lib/upi";
import { Section } from "./section";
import { useSettings } from "./use-settings";

export function Payments({ settings }: { settings: StoreSettings }) {
  return (
    <>
      {settings.razorpay.hasSecret && settings.upiId && (
        <p className="mb-8 rounded-xl bg-canvas px-4 py-3 text-soft">
          Both are on. Customers get a <b className="font-semibold text-ink">Razorpay</b> link, and UPI steps in if Razorpay can&rsquo;t make one.
        </p>
      )}
      <Upi settings={settings} />
      <Razorpay settings={settings} />
    </>
  );
}

function Upi({ settings }: { settings: StoreSettings }) {
  const { pending, errors, save } = useSettings();
  const [upiId, setUpiId] = useState(settings.upiId ?? "");
  return (
    <Section
      title="UPI"
      description="No fees and no account to open. The customer pays your UPI ID, gives us the reference number, and you confirm it once the money shows in your bank."
    >
      <form
        className="flex flex-col gap-6 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          void save({ upiId });
        }}
      >
        <div className="flex-1 space-y-4">
          <Field label="Your UPI ID" hint="Check it carefully. This is where customers' money goes." error={errors.upiId}>
            {(control) => (
              <Input {...control} className="font-mono" value={upiId} onChange={(event) => setUpiId(event.target.value)} placeholder="yourshop@okhdfcbank" autoComplete="off" autoCapitalize="none" spellCheck={false} />
            )}
          </Field>
          <Button type="submit" loading={pending} disabled={upiId.trim() === (settings.upiId ?? "")}>
            Save
          </Button>
        </div>
        {settings.upiId ? (
          <div className="w-32 shrink-0">
            <QrCode value={upiLink({ id: settings.upiId, payee: settings.name, amount: 1, note: "Wappify test" })} label="QR code to pay your store ₹1" />
            <p className="mt-2 text-xs text-soft">Scan to pay yourself ₹1 and see it arrive.</p>
          </div>
        ) : (
          <div className="flex size-32 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-line-strong text-faint max-sm:hidden">
            <QrIcon className="size-8" aria-hidden />
          </div>
        )}
      </form>
    </Section>
  );
}

function Razorpay({ settings }: { settings: StoreSettings }) {
  const { razorpay } = settings;
  const { pending, save } = useSettings();
  const connected = Boolean(razorpay.keyId && razorpay.hasSecret);
  const [form, setForm] = useState({ keyId: razorpay.keyId ?? "", keySecret: "", webhookSecret: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (changes: Partial<typeof form>) => setForm((now) => ({ ...now, ...changes }));

  const submit = async () => {
    const result = check(razorpaySchema, form);
    if ("errors" in result) return setErrors(result.errors);
    if (!result.data.keySecret && (!connected || result.data.keyId !== razorpay.keyId)) {
      return setErrors({ keySecret: "Enter the secret that goes with this key." });
    }
    setErrors({});
    if (await save({ razorpay: result.data }, "Razorpay saved")) set({ keySecret: "", webhookSecret: "" });
  };

  return (
    <Section
      title="Razorpay"
      description="Cards, UPI, netbanking and wallets through your own Razorpay account. Payments confirm themselves, so there's nothing to check by hand."
    >
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {connected && (
          <div className="flex flex-wrap gap-2">
            <Badge tone="leaf">Connected{razorpay.keyId?.startsWith("rzp_test_") && " in test mode"}</Badge>
            {!razorpay.hasWebhookSecret && <Badge tone="gold">Payments won&rsquo;t confirm themselves yet</Badge>}
          </div>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Key ID" error={errors.keyId}>
            {(control) => <Input {...control} className="font-mono" value={form.keyId} onChange={(event) => set({ keyId: event.target.value })} placeholder="rzp_live_…" autoComplete="off" spellCheck={false} />}
          </Field>
          <Field label="Key secret" error={errors.keySecret}>
            {(control) => (
              <Input
                {...control}
                type="password"
                className="font-mono"
                value={form.keySecret}
                onChange={(event) => set({ keySecret: event.target.value })}
                placeholder={razorpay.hasSecret ? "Saved. Type to replace" : ""}
                autoComplete="new-password"
              />
            )}
          </Field>
        </div>
        <div className="rounded-xl bg-canvas p-4">
          <p className="font-semibold">So payments confirm themselves</p>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-soft marker:text-faint">
            <li>
              In Razorpay, open <b className="font-semibold text-ink">Account &amp; Settings</b>, then <b className="font-semibold text-ink">Webhooks</b>, and add this address:
            </li>
          </ol>
          <div className="mt-2 flex items-center gap-1.5">
            <code className="min-w-0 flex-1 truncate rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs">{razorpay.webhookUrl}</code>
            <Button variant="secondary" size="icon" onClick={() => void copy(razorpay.webhookUrl, "Address copied")} aria-label="Copy webhook address">
              <Copy />
            </Button>
          </div>
          <ol start={2} className="mt-3 list-decimal space-y-1 pl-4 text-soft marker:text-faint">
            <li>
              Tick <code className="font-mono text-ink">payment_link.paid</code>, <code className="font-mono text-ink">payment_link.cancelled</code> and{" "}
              <code className="font-mono text-ink">payment_link.expired</code>.
            </li>
            <li>Choose any secret, and type the same one here:</li>
          </ol>
          <Input
            type="password"
            aria-label="Webhook secret"
            className="mt-2 font-mono"
            value={form.webhookSecret}
            onChange={(event) => set({ webhookSecret: event.target.value })}
            placeholder={razorpay.hasWebhookSecret ? "Saved. Type to replace" : "Webhook secret"}
            autoComplete="new-password"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={pending}>
            {connected ? "Save changes" : "Connect Razorpay"}
          </Button>
          {connected && (
            <ConfirmDialog
              trigger={<Button variant="ghost">Disconnect</Button>}
              title="Disconnect Razorpay?"
              description={settings.upiId ? "New orders will be paid by UPI. Links already sent still work, but you'd have to confirm those by hand." : "The assistant won't be able to take payments until you connect it again or add a UPI ID."}
              action="Disconnect"
              onConfirm={async () => {
                const done = await save({ razorpay: null }, "Razorpay disconnected");
                if (done) setForm({ keyId: "", keySecret: "", webhookSecret: "" });
                return Boolean(done);
              }}
            />
          )}
        </div>
      </form>
    </Section>
  );
}
