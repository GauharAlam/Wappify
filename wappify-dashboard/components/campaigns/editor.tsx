"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, AtSign, Ban, CalendarClock, CircleCheck, Clock3, SendHorizontal, Trash2, type LucideIcon } from "lucide-react";
import useSWR from "swr";
import { renderMessage, type Audience } from "@wappify/core";
import { Page } from "@/components/app/page";
import { useStore } from "@/components/app/store-context";
import { useTags } from "@/components/app/tags";
import { Phone } from "@/components/chat/phone";
import { WhatsAppText } from "@/components/chat/text";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ConfirmDialog, Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay";
import { check, send, useAction } from "@/lib/client";
import type { CampaignDetail, CampaignUsage } from "@/lib/queries/campaigns";
import { campaignSchema } from "@/lib/schemas";
import { cn, plural } from "@/lib/utils";

interface Reach {
  total: number;
  inWindow: number;
  usage: CampaignUsage;
}

export interface Draft {
  id: string | null;
  name: string;
  body: string;
  templateSid: string | null;
  audience: Audience;
}

/** Writes a campaign while showing exactly what arrives and exactly who gets it. */
export function CampaignEditor({ draft }: { draft: Draft }) {
  const { org } = useStore();
  const router = useRouter();
  const { pending, run } = useAction();
  const [form, setForm] = useState(draft);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (changes: Partial<Draft>) => setForm((now) => ({ ...now, ...changes }));

  const { data: reach } = useSWR<Reach>(["/api/campaigns/audience", JSON.stringify(form.audience)], () =>
    send<Reach>("POST", "/api/campaigns/audience", { audience: form.audience }),
  );
  const template = Boolean(form.templateSid?.trim());
  const left = !reach || reach.usage.limit === null ? Infinity : Math.max(0, reach.usage.limit - reach.usage.used);
  const receiving = reach ? Math.min(template ? reach.total : reach.inWindow, left) : 0;

  /** Saves what's on screen and returns the campaign's id. */
  const save = async (): Promise<string | null> => {
    const result = check(campaignSchema, { name: form.name, body: form.body, templateSid: form.templateSid, audience: form.audience });
    if ("errors" in result) {
      setErrors(result.errors);
      return null;
    }
    setErrors({});
    const saved = await run(() =>
      form.id
        ? send<CampaignDetail>("PATCH", `/api/campaigns/${form.id}`, { action: "save", campaign: result.data })
        : send<CampaignDetail>("POST", "/api/campaigns", result.data),
    );
    if (saved) set({ id: saved.value.id });
    return saved?.value.id ?? null;
  };
  const saveDraft = async () => {
    const id = await save();
    if (id) router.push("/campaigns");
  };
  const launch = async (at: Date | null) => {
    const id = await save();
    const done = id && (await run(() => send("PATCH", `/api/campaigns/${id}`, { action: "launch", at: at?.toISOString() ?? null }), at ? "Scheduled" : "On its way"));
    if (!done) return false;
    router.push(`/campaigns/${id}`);
    router.refresh();
    return true;
  };
  const remove = async () => {
    if (await run(() => send("DELETE", `/api/campaigns/${form.id}`), "Draft deleted")) router.push("/campaigns");
  };

  return (
    <Page className="max-w-5xl">
      <BackLink />
      <h1 className="display pb-6 text-[1.75rem]">{draft.id ? "Edit campaign" : "New campaign"}</h1>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          <Field label="Name" hint="Only your team sees this." error={errors.name}>
            {(control) => <Input {...control} value={form.name} maxLength={80} onChange={(event) => set({ name: event.target.value })} placeholder="New prints, January" />}
          </Field>
          <AudienceField audience={form.audience} error={errors.audience} onChange={(audience) => set({ audience })} />
          <MessageField value={form.body} error={errors.body} onChange={(body) => set({ body })} />
          <Field
            label="Approved template"
            error={errors.templateSid}
            hint={
              <>
                Needed to reach people who haven&rsquo;t written in the last 24 hours. Get the message approved in Twilio&rsquo;s Content Template Builder, with{" "}
                {"{{1}}"} for the customer&rsquo;s name and {"{{2}}"} for your store, then paste its ID here.
              </>
            }
          >
            {(control) => (
              <Input {...control} className="font-mono" value={form.templateSid ?? ""} onChange={(event) => set({ templateSid: event.target.value || null })} placeholder="HX… (optional)" spellCheck={false} />
            )}
          </Field>
        </div>

        <div className="space-y-4 lg:sticky lg:top-0">
          <Phone store={org.name} logo={org.logoUrl} className="h-80">
            <p className="mx-auto my-3 rounded-full bg-surface px-3 py-0.5 text-2xs font-semibold text-soft">Today</p>
            <div className="max-w-[88%] rounded-2xl rounded-tl-md bg-surface px-3.5 py-2 leading-relaxed shadow-card">
              {form.body.trim() ? (
                <WhatsAppText links={false}>{renderMessage(form.body, { name: "Priya Sharma", store: org.name })}</WhatsAppText>
              ) : (
                <span className="text-faint">Your message shows here as you write it.</span>
              )}
            </div>
            {template && <p className="mt-2 px-1 text-2xs text-soft">Customers get the text approved in Twilio, so keep this the same.</p>}
          </Phone>
          <Preflight reach={reach} template={template} receiving={receiving} left={left} />
          <div className="space-y-2">
            <ConfirmDialog
              trigger={
                <Button size="lg" className="w-full" disabled={receiving === 0 || pending}>
                  <SendHorizontal /> {receiving > 0 ? `Send to ${plural(receiving, "customer")}` : "Nobody to send to"}
                </Button>
              }
              title={`Send to ${plural(receiving, "customer")} now?`}
              description="Messages that have gone out can't be taken back. You can stop the rest while it's sending."
              action="Send now"
              variant="primary"
              onConfirm={() => launch(null)}
            />
            <div className="flex gap-2">
              <Schedule disabled={pending} onSchedule={launch} />
              <Button variant="secondary" className="flex-1" onClick={saveDraft} loading={pending}>
                Save draft
              </Button>
            </div>
            {form.id && (
              <Button variant="ghost" size="sm" className="w-full text-danger-ink hover:bg-danger-tint hover:text-danger-ink" onClick={remove}>
                <Trash2 /> Delete draft
              </Button>
            )}
          </div>
        </div>
      </div>
    </Page>
  );
}

export function BackLink() {
  return (
    <Link href="/campaigns" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-soft hover:text-ink">
      <ArrowLeft className="size-3.5" aria-hidden /> Campaigns
    </Link>
  );
}

const audiences: { kind: Exclude<Audience["kind"], "contacts">; label: string; text: string }[] = [
  { kind: "all", label: "All customers", text: "Everyone who has written to you" },
  { kind: "buyers", label: "Have bought before", text: "At least one paid order" },
  { kind: "leads", label: "Haven't bought yet", text: "Wrote in, but never paid" },
  { kind: "lapsed", label: "Haven't bought lately", text: "Bought once, then went quiet" },
  { kind: "tag", label: "Has a tag", text: "Only customers you've tagged" },
];

function AudienceField({ audience, error, onChange }: { audience: Audience; error?: string; onChange: (audience: Audience) => void }) {
  const { data: tags } = useTags();
  const choose = (kind: (typeof audiences)[number]["kind"]) => {
    if (kind === "lapsed") onChange({ kind, days: 60 });
    else if (kind === "tag") onChange({ kind, tagId: tags?.[0]?.id ?? "" });
    else onChange({ kind });
  };
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">Who gets it</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {audiences.map((option) => {
          const on = audience.kind === option.kind;
          const impossible = option.kind === "tag" && tags?.length === 0;
          return (
            <label
              key={option.kind}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary",
                on ? "border-primary bg-leaf-tint/50 ring-1 ring-primary" : "border-line-strong hover:bg-canvas",
                impossible && "pointer-events-none opacity-50",
              )}
            >
              <input type="radio" name="audience" checked={on} disabled={impossible} onChange={() => choose(option.kind)} className="mt-1 accent-[rgb(var(--primary))]" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{option.label}</span>
                <span className="block text-xs text-soft">{option.text}</span>
                {on && audience.kind === "lapsed" && (
                  <Select value={audience.days} onChange={(event) => onChange({ kind: "lapsed", days: Number(event.target.value) })} aria-label="How long ago" className="mt-2">
                    {[30, 60, 90, 180, 365].map((days) => (
                      <option key={days} value={days}>
                        Not in {days} days
                      </option>
                    ))}
                  </Select>
                )}
                {on && audience.kind === "tag" && (
                  <Select value={audience.tagId} onChange={(event) => onChange({ kind: "tag", tagId: event.target.value })} aria-label="Which tag" className="mt-2">
                    {tags?.map((tag) => (
                      <option key={tag.id} value={tag.id}>
                        {tag.name}
                      </option>
                    ))}
                  </Select>
                )}
              </span>
            </label>
          );
        })}
      </div>
      {error && <p className="mt-1.5 text-xs font-medium text-danger-ink">{error}</p>}
    </fieldset>
  );
}

const MAX = 1024;

function MessageField({ value, error, onChange }: { value: string; error?: string; onChange: (body: string) => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const insert = (text: string) => {
    const element = box.current;
    const at = element?.selectionStart ?? value.length;
    onChange(value.slice(0, at) + text + value.slice(element?.selectionEnd ?? at));
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(at + text.length, at + text.length);
    });
  };
  return (
    <Field
      label="Message"
      error={error}
      hint={
        <span className="flex justify-between gap-4">
          <span>*bold* and _italic_ work, just like in WhatsApp.</span>
          <span className="num">
            {value.length}/{MAX}
          </span>
        </span>
      }
    >
      {(control) => (
        <>
          <Textarea
            {...control}
            ref={box}
            value={value}
            maxLength={MAX}
            onChange={(event) => onChange(event.target.value)}
            className="min-h-40"
            placeholder="Hi {{name}}, our January prints are in. Reply *catalogue* to see them."
          />
          <Button variant="ghost" size="sm" className="-ml-2 mt-1" onClick={() => insert("{{name}}")}>
            <AtSign /> Insert their first name
          </Button>
        </>
      )}
    </Field>
  );
}

/** What will happen, in numbers, before it does. */
function Preflight({ reach, template, receiving, left }: { reach?: Reach; template: boolean; receiving: number; left: number }) {
  if (!reach) return <Card className="h-28 animate-pulse bg-sunken" />;
  const closed = template ? 0 : reach.total - reach.inWindow;
  const overLimit = Math.max(0, (template ? reach.total : reach.inWindow) - left);
  return (
    <Card className="space-y-2.5 p-4">
      <Line icon={CircleCheck} className="text-leaf-ink" count={receiving}>
        will get it
      </Line>
      {closed > 0 && (
        <Line icon={Clock3} className="text-gold-ink" count={closed}>
          won&rsquo;t: they last wrote more than 24 hours ago, and WhatsApp needs an approved template for that
        </Line>
      )}
      {overLimit > 0 && (
        <Line icon={Ban} className="text-danger-ink" count={overLimit}>
          won&rsquo;t: that&rsquo;s past your plan&rsquo;s limit for this month
        </Line>
      )}
      {reach.usage.limit !== null && (
        <p className="border-t border-line pt-2.5 text-xs text-soft">
          <span className="num">{Math.max(0, left - receiving).toLocaleString("en-IN")}</span> messages left this month after this.
        </p>
      )}
    </Card>
  );
}

function Line({ icon: Icon, count, className, children }: { icon: LucideIcon; count: number; className: string; children: React.ReactNode }) {
  return (
    <p className="flex gap-2.5">
      <Icon className={cn("mt-0.5 size-4 shrink-0", className)} aria-hidden />
      <span className="text-soft">
        <b className="num font-bold text-ink">{count.toLocaleString("en-IN")}</b> {children}
      </span>
    </p>
  );
}

/** The time typed is the store's, wherever the person typing it happens to be. */
function inTimezone(local: string, timeZone: string): Date {
  const guess = new Date(`${local}:00Z`);
  const shown = new Date(guess.toLocaleString("en-US", { timeZone }) + " UTC");
  return new Date(guess.getTime() - (shown.getTime() - guess.getTime()));
}

function Schedule({ disabled, onSchedule }: { disabled: boolean; onSchedule: (at: Date) => Promise<boolean> }) {
  const { timezone } = useStore().org;
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState("");
  const at = when ? inTimezone(when, timezone) : null;
  const past = at !== null && at.getTime() <= Date.now();
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="secondary" className="flex-1" disabled={disabled}>
          <CalendarClock /> Schedule
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="space-y-3 p-4">
        <Field label="Send at" hint={`${timezone.replace("_", " ")} time`} error={past ? "That time has passed." : undefined}>
          {(control) => <Input {...control} type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} />}
        </Field>
        <Button
          className="w-full"
          disabled={!at || past}
          onClick={async () => {
            if (await onSchedule(at!)) setOpen(false);
          }}
        >
          Schedule
        </Button>
      </PopoverContent>
    </Popover>
  );
}
