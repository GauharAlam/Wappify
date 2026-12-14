"use client";

import { useEffect, useState } from "react";
import { BellRing, CheckCircle2, MessageCircle, Smartphone } from "lucide-react";
import useSWR from "swr";
import { displayPhone } from "@wappify/core";
import { useStore } from "@/components/app/store-context";
import { copy, QrCode, StoreLink } from "@/components/app/store-link";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/overlay";
import { send, useAction } from "@/lib/client";
import type { StoreSettings } from "@/lib/queries/store";
import { Section } from "./section";

export function WhatsApp({ settings }: { settings: StoreSettings }) {
  return (
    <>
      <Section title="Your WhatsApp link" description="Put it in your Instagram bio, on your counter, on your packets. It's how customers reach this store.">
        {settings.storeLink ? (
          <>
            <StoreLink link={settings.storeLink} storeCode={settings.storeCode} />
            <p className="mt-5 rounded-xl bg-canvas px-4 py-3 text-soft">
              The link opens a chat with <b className="num font-semibold text-ink">{displayPhone(settings.platformNumber)}</b> with{" "}
              <button type="button" onClick={() => void copy(`STORE-${settings.storeCode}`, "Code copied")} className="font-mono font-medium text-ink underline decoration-dotted underline-offset-4">
                STORE-{settings.storeCode}
              </button>{" "}
              already typed. That code is what brings them to you, so ask customers to send it as it is.
            </p>
          </>
        ) : (
          <p className="text-soft">Your link appears here once Wappify&rsquo;s WhatsApp number is connected.</p>
        )}
      </Section>
      <Alerts ready={Boolean(settings.platformNumber)} initial={{ number: settings.alertNumber && displayPhone(settings.alertNumber), verified: settings.alertNumberVerified }} />
      <BrowserAlerts />
    </>
  );
}

interface AlertPhone {
  number: string | null;
  verified: boolean;
}

/** The owner messages us from the phone they want alerts on, which proves it's theirs. */
function Alerts({ ready, initial }: { ready: boolean; initial: AlertPhone }) {
  const { isDemo } = useStore();
  const { pending, run } = useAction();
  const [check, setCheck] = useState<{ text: string; link: string; expiresAt: string } | null>(null);
  const { data: phone = initial, mutate } = useSWR<AlertPhone>("/api/settings/alerts", {
    fallbackData: initial,
    refreshInterval: check ? 2_000 : 0,
  });

  useEffect(() => {
    if (phone.verified) setCheck(null);
  }, [phone.verified]);

  const start = async () => {
    const started = await run(() => send<{ text: string; link: string; expiresAt: string }>("POST", "/api/settings/alerts"));
    if (started) setCheck(started.value);
  };

  return (
    <Section title="Alerts on your phone" description="We'll WhatsApp you when a customer needs a person or says they've paid.">
      {phone.verified && phone.number ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
          <p className="flex items-center gap-2.5">
            <CheckCircle2 className="size-5 text-leaf" aria-hidden />
            <span>
              Alerts go to <b className="num font-semibold">{phone.number}</b>
            </span>
          </p>
          <ConfirmDialog
            trigger={
              <Button variant="secondary" size="sm">
                Stop alerts
              </Button>
            }
            title="Stop alerts on this phone?"
            description="You can connect it again, or a different one, whenever you like."
            action="Stop alerts"
            onConfirm={async () => {
              const done = await run(() => send("DELETE", "/api/settings/alerts"));
              if (done) await mutate({ number: null, verified: false });
              return Boolean(done);
            }}
          />
        </div>
      ) : check ? (
        <div className="flex flex-col gap-5 rounded-xl border border-line p-5 sm:flex-row sm:items-center">
          <QrCode value={check.link} label="QR code that opens WhatsApp with your code typed" className="size-36 shrink-0 max-sm:hidden" />
          <div className="space-y-3">
            <p className="font-semibold">Send this from the phone you want alerts on</p>
            <p>
              <button type="button" onClick={() => void copy(check.text, "Code copied")} className="rounded-lg bg-sunken px-3 py-1.5 font-mono text-base font-medium">
                {check.text}
              </button>
            </p>
            <p className="text-soft">
              <span className="max-sm:hidden">Scan to open WhatsApp with it already typed, then press send.</span>
              <span className="sm:hidden">Open WhatsApp with it already typed, then press send.</span> The code works for 15 minutes.
            </p>
            <div className="flex flex-wrap gap-2">
              {isDemo ? (
                <Button size="sm" loading={pending} onClick={() => void run(() => send("PUT", "/api/settings/alerts", { text: check.text })).then(() => mutate())}>
                  Pretend to send it
                </Button>
              ) : (
                <Button size="sm" asChild>
                  <a href={check.link} target="_blank" rel="noreferrer">
                    <MessageCircle /> Open WhatsApp
                  </a>
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setCheck(null)}>
                Cancel
              </Button>
            </div>
            <p className="flex items-center gap-2 text-xs text-soft" role="status">
              <span className="size-1.5 animate-blink rounded-full bg-leaf" aria-hidden /> Waiting for your message
            </p>
          </div>
        </div>
      ) : !ready ? (
        <p className="text-soft">You can connect a phone here once Wappify&rsquo;s WhatsApp number is connected.</p>
      ) : (
        <Button variant="secondary" onClick={start} loading={pending}>
          <Smartphone /> Connect a phone
        </Button>
      )}
    </Section>
  );
}

function BrowserAlerts() {
  const [state, setState] = useState<NotificationPermission | "unsupported" | null>(null);
  useEffect(() => setState("Notification" in window ? Notification.permission : "unsupported"), []);
  if (state === null || state === "unsupported") return null;
  return (
    <Section title="Alerts in this browser" description="A notification when a customer needs a person and Wappify is in the background.">
      {state === "granted" ? (
        <p className="flex items-center gap-2.5">
          <CheckCircle2 className="size-5 text-leaf" aria-hidden /> On for this browser
        </p>
      ) : state === "denied" ? (
        <p className="text-soft">Your browser is blocking them. Allow notifications for this site in its settings, then reload.</p>
      ) : (
        <Button variant="secondary" onClick={() => void Notification.requestPermission().then(setState)}>
          <BellRing /> Turn on
        </Button>
      )}
    </Section>
  );
}
