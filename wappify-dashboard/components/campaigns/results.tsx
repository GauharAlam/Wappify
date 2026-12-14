"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { CopyPlus, Square, Undo2 } from "lucide-react";
import useSWR from "swr";
import { renderMessage } from "@wappify/core";
import { Page } from "@/components/app/page";
import { Time, useStore } from "@/components/app/store-context";
import { WhatsAppText } from "@/components/chat/text";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardHeader, type Tone } from "@/components/ui/display";
import { ConfirmDialog } from "@/components/ui/overlay";
import { send, useAction } from "@/lib/client";
import type { CampaignDetail } from "@/lib/queries/campaigns";
import { cn, plural } from "@/lib/utils";
import { BackLink } from "./editor";
import { CampaignStatus, share } from "./status";

const recipientStates: Record<CampaignDetail["recipients"][number]["status"], { label: string; tone: Tone }> = {
  PENDING: { label: "Waiting", tone: "outline" },
  SENDING: { label: "Sending", tone: "outline" },
  SENT: { label: "Sent", tone: "neutral" },
  DELIVERED: { label: "Delivered", tone: "neutral" },
  READ: { label: "Read", tone: "leaf" },
  FAILED: { label: "Failed", tone: "danger" },
  SKIPPED: { label: "Left out", tone: "gold" },
};

export function CampaignResults({ initial }: { initial: CampaignDetail }) {
  const router = useRouter();
  const { org, isManager } = useStore();
  const { pending, run } = useAction();
  const key = `/api/campaigns/${initial.id}`;
  const { data: campaign = initial, mutate } = useSWR<CampaignDetail>(key, {
    fallbackData: initial,
    refreshInterval: (latest) => (latest?.status === "SENDING" ? 1_500 : latest?.status === "SCHEDULED" ? 5_000 : 0),
  });
  const { stats, status } = campaign;

  const change = async (action: "stop" | "unschedule", done: string) => {
    const result = await run(() => send<CampaignDetail>("PATCH", key, { action }), done);
    if (!result) return false;
    await mutate(result.value, { revalidate: false });
    // Back to a draft, which this page shows as the editor.
    if (action === "unschedule") router.refresh();
    return true;
  };
  const reuse = async () => {
    const { name, body, templateSid, audience } = campaign;
    const copy = await run(() => send<CampaignDetail>("POST", "/api/campaigns", { name: `${name} again`.slice(0, 80), body, templateSid, audience }));
    if (copy) router.push(`/campaigns/${copy.value.id}`);
  };

  return (
    <Page className="max-w-5xl">
      <BackLink />
      <header className="flex flex-wrap items-start justify-between gap-4 pb-6">
        <div className="min-w-0">
          <h1 className="display flex flex-wrap items-center gap-3 text-[1.75rem]">
            {campaign.name} <CampaignStatus status={status} />
          </h1>
          <p className="mt-2 text-soft">
            {campaign.audienceLabel}
            {campaign.createdBy && ` · by ${campaign.createdBy}`}
            {campaign.startedAt && (
              <>
                {" · "}
                <Time at={campaign.startedAt} as="datetime" />
              </>
            )}
          </p>
        </div>
        {isManager && (
          <div className="flex gap-2">
            {status === "SENDING" && (
              <ConfirmDialog
                trigger={
                  <Button variant="secondary">
                    <Square /> Stop
                  </Button>
                }
                title="Stop sending?"
                description={`${plural(stats.waiting, "customer")} won't get it. Messages already sent can't be taken back.`}
                action="Stop sending"
                onConfirm={() => change("stop", "Stopped")}
              />
            )}
            {status === "SCHEDULED" && (
              <Button variant="secondary" onClick={() => change("unschedule", "Back to a draft")} loading={pending}>
                <Undo2 /> Don&rsquo;t send yet
              </Button>
            )}
            {status !== "SENDING" && status !== "SCHEDULED" && (
              <Button variant="secondary" onClick={reuse} loading={pending}>
                <CopyPlus /> Use again
              </Button>
            )}
          </div>
        )}
      </header>

      {status === "SCHEDULED" && campaign.scheduledAt && (
        <p className="mb-6 rounded-xl bg-gold-tint px-4 py-3 font-medium text-gold-ink">
          Goes out on <Time at={campaign.scheduledAt} as="datetime" />. Who gets it is decided at that moment.
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-4">
          {stats.total > 0 && <Funnel campaign={campaign} />}
          {campaign.recipients.length > 0 && (
            <Card className="overflow-hidden">
              <CardHeader title="Customer by customer" description={stats.total > campaign.recipients.length ? `The latest ${campaign.recipients.length} of ${stats.total.toLocaleString("en-IN")}` : undefined} />
              <ul className="max-h-[28rem] divide-y divide-line overflow-y-auto px-5 pb-2">
                {campaign.recipients.map((recipient) => {
                  const state = recipientStates[recipient.status];
                  return (
                    <li key={recipient.id} className="flex items-center gap-3 py-2.5">
                      <span className="min-w-0 flex-1">
                        <Link href={`/contacts?customer=${recipient.contactId}`} className="font-medium hover:underline">
                          {recipient.name}
                        </Link>
                        {recipient.reason && <span className="block truncate text-xs text-soft">{recipient.reason}</span>}
                      </span>
                      <Badge tone={state.tone}>{state.label}</Badge>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
        <Card className="p-5">
          <h2 className="mb-3 font-bold">The message</h2>
          <div className="rounded-2xl rounded-tl-md bg-canvas px-3.5 py-2.5 leading-relaxed">
            <WhatsAppText>{renderMessage(campaign.body, { name: "Priya Sharma", store: org.name })}</WhatsAppText>
          </div>
          {campaign.templateSid && (
            <p className="mt-3 text-xs text-soft">
              Template <span className="break-all font-mono">{campaign.templateSid}</span>
            </p>
          )}
        </Card>
      </div>
    </Page>
  );
}

function Funnel({ campaign: { stats, reasons, status } }: { campaign: CampaignDetail }) {
  const steps = [
    { label: "Chosen", value: stats.total, fill: "bg-line-strong" },
    { label: "Sent", value: stats.reached, fill: "bg-leaf/35" },
    { label: "Delivered", value: stats.delivered, fill: "bg-leaf/65" },
    { label: "Read", value: stats.read, fill: "bg-leaf" },
  ];
  return (
    <Card>
      <CardHeader title={status === "SENDING" ? `Sending, ${plural(stats.waiting, "customer")} to go` : "How it went"} />
      <dl className="space-y-3 px-5 pb-5 pt-3">
        {steps.map((step) => (
          <div key={step.label} className="grid grid-cols-[5rem_1fr_6rem] items-center gap-3">
            <dt className="font-medium">{step.label}</dt>
            <span className="h-5 overflow-hidden rounded bg-canvas" aria-hidden>
              <span className={cn("block h-full rounded transition-[width] duration-500", step.fill)} style={{ width: `${share(step.value, stats.total)}%` }} />
            </span>
            <dd className="num text-right">
              <b className="font-bold">{step.value.toLocaleString("en-IN")}</b> <span className="text-xs text-soft">{share(step.value, stats.total)}%</span>
            </dd>
          </div>
        ))}
      </dl>
      {reasons.length > 0 && (
        <div className="border-t border-line px-5 py-4">
          <h3 className="text-sm font-semibold">Why some didn&rsquo;t get it</h3>
          <ul className="mt-2 space-y-1.5">
            {reasons.map(({ reason, count }) => (
              <li key={reason} className="flex gap-3 text-soft">
                <b className="num min-w-8 text-right font-bold text-ink">{count.toLocaleString("en-IN")}</b>
                {reason}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
