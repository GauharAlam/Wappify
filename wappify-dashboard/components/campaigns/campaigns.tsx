"use client";

import Link from "next/link";
import { Megaphone, Plus } from "lucide-react";
import useSWR from "swr";
import { Page } from "@/components/app/page";
import { Time, useStore } from "@/components/app/store-context";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/display";
import type { CampaignRow, CampaignUsage } from "@/lib/queries/campaigns";
import { cn } from "@/lib/utils";
import { CampaignStatus, share } from "./status";

export function Campaigns({ initial, usage }: { initial: CampaignRow[]; usage: CampaignUsage }) {
  const { isManager } = useStore();
  const { data: campaigns = initial } = useSWR<CampaignRow[]>("/api/campaigns", {
    fallbackData: initial,
    // Only worth asking often while something is on its way out.
    refreshInterval: (latest) => (latest?.some((c) => c.status === "SENDING" || c.status === "SCHEDULED") ? 3_000 : 0),
  });
  const create = isManager && (
    <Button asChild className="max-sm:w-full">
      <Link href="/campaigns/new">
        <Plus /> New campaign
      </Link>
    </Button>
  );

  return (
    <Page>
      <PageHeader title="Campaigns" description="One message to many customers. People who replied STOP are always left out.">
        {create}
      </PageHeader>
      <Usage usage={usage} />
      {campaigns.length === 0 ? (
        <EmptyState icon={Megaphone} title="No campaigns yet" action={create}>
          Tell past customers about new stock, a festival offer, or something that&rsquo;s back.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {campaigns.map((campaign) => (
            <li key={campaign.id}>
              <Link href={`/campaigns/${campaign.id}`} className="grid gap-x-6 gap-y-3 px-4 py-4 transition-colors hover:bg-canvas/60 sm:px-5 md:grid-cols-[1fr_16rem] md:items-center">
                <span className="min-w-0">
                  <span className="flex items-center gap-2.5">
                    <span className="truncate font-semibold">{campaign.name}</span>
                    <CampaignStatus status={campaign.status} />
                  </span>
                  <span className="mt-1 block truncate text-soft">{campaign.body}</span>
                  <span className="mt-1 block text-xs text-faint">
                    {campaign.audienceLabel}
                    {" · "}
                    <When campaign={campaign} />
                  </span>
                </span>
                {campaign.stats.total > 0 && <Reach campaign={campaign} />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

function When({ campaign }: { campaign: CampaignRow }) {
  if (campaign.status === "SCHEDULED" && campaign.scheduledAt) return <>goes out <Time at={campaign.scheduledAt} as="datetime" /></>;
  if (campaign.startedAt) return <>sent <Time at={campaign.startedAt} as="datetime" /></>;
  return <>started <Time at={campaign.createdAt} as="date" /></>;
}

function Reach({ campaign }: { campaign: CampaignRow }) {
  const { reached, read, total } = campaign.stats;
  return (
    <span className="block">
      <span className="flex items-baseline justify-between gap-3 text-xs text-soft">
        <span>
          <b className="num text-sm font-bold text-ink">{reached.toLocaleString("en-IN")}</b> reached
        </span>
        <span>
          <b className="num text-sm font-bold text-ink">{share(read, reached)}%</b> read
        </span>
      </span>
      <span className="mt-1.5 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
        <span className="bg-leaf" style={{ width: `${share(read, total)}%` }} />
        <span className="bg-leaf/35" style={{ width: `${share(reached - read, total)}%` }} />
      </span>
    </span>
  );
}

export function Usage({ usage: { used, limit }, className }: { usage: CampaignUsage; className?: string }) {
  if (limit === null) return null;
  const left = Math.max(0, limit - used);
  return (
    <div className={cn("mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-canvas px-4 py-3", className)}>
      <p className="flex-1 basis-56 text-soft">
        <b className="num font-bold text-ink">{used.toLocaleString("en-IN")}</b> of {limit.toLocaleString("en-IN")} campaign messages used this month.
        {left === 0 && " More go out from the 1st."}
      </p>
      <span className="h-1.5 w-40 overflow-hidden rounded-full bg-line" aria-hidden>
        <span className={cn("block h-full rounded-full", left === 0 ? "bg-danger" : "bg-leaf")} style={{ width: `${Math.min(100, share(used, limit))}%` }} />
      </span>
      <Link href="/settings/billing" className="text-xs font-semibold underline underline-offset-2">
        Plans
      </Link>
    </div>
  );
}
