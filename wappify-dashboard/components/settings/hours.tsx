"use client";

import { useState } from "react";
import { CopyCheck } from "lucide-react";
import { isWithinBusinessHours, WEEKDAYS, type BusinessHours, type Weekday } from "@wappify/core";
import { useStore } from "@/components/app/store-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/display";
import { Field, Input, Switch, Textarea } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { Section } from "./section";
import { useSettings } from "./use-settings";

const names: Record<Weekday, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

type Form = { enabled: boolean; outOfOfficeMessage: string; schedule: Record<Weekday, { start: string; end: string; closed: boolean }> };

const toForm = (hours: BusinessHours | null): Form => ({
  enabled: hours?.enabled ?? false,
  outOfOfficeMessage: hours?.outOfOfficeMessage ?? "",
  schedule: Object.fromEntries(
    WEEKDAYS.map((day) => {
      const saved = hours?.schedule[day];
      return [day, { start: saved?.start || "10:00", end: saved?.end || "19:00", closed: saved ? Boolean(saved.closed) : hours ? true : day === "sun" }];
    }),
  ) as Form["schedule"],
});

export function Hours({ initial }: { initial: BusinessHours | null }) {
  const { org } = useStore();
  const { pending, save, errors } = useSettings();
  const [form, setForm] = useState(() => toForm(initial));
  const setDay = (day: Weekday, changes: Partial<Form["schedule"][Weekday]>) =>
    setForm((now) => ({ ...now, schedule: { ...now.schedule, [day]: { ...now.schedule[day], ...changes } } }));
  const firstOpen = WEEKDAYS.find((day) => !form.schedule[day].closed);
  const copyToAll = () => {
    if (!firstOpen) return;
    const { start, end } = form.schedule[firstOpen];
    setForm((now) => ({
      ...now,
      schedule: Object.fromEntries(WEEKDAYS.map((day) => [day, { ...now.schedule[day], start, end }])) as Form["schedule"],
    }));
  };
  const openNow = isWithinBusinessHours(form, org.timezone);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save({ hours: form });
      }}
    >
      <Section title="Opening hours" description="Optional. The assistant can sell all night; set hours if you'd rather customers know when someone is around.">
        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-line px-4 py-3">
          <span>
            <span className="font-semibold">Keep opening hours</span>
            {form.enabled && (
              <Badge tone={openNow ? "leaf" : "neutral"} className="ml-2.5">
                {openNow ? "Open now" : "Closed now"}
              </Badge>
            )}
          </span>
          <Switch checked={form.enabled} onCheckedChange={(enabled) => setForm((now) => ({ ...now, enabled }))} aria-label="Keep opening hours" />
        </label>

        {form.enabled && (
          <div className="mt-6">
            <ul className="divide-y divide-line rounded-xl border border-line">
              {WEEKDAYS.map((day) => {
                const hours = form.schedule[day];
                return (
                  <li key={day} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
                    <label className="flex w-36 cursor-pointer items-center gap-3 font-medium">
                      <Switch checked={!hours.closed} onCheckedChange={(open) => setDay(day, { closed: !open })} aria-label={`Open on ${names[day]}`} />
                      <span className={cn(hours.closed && "text-soft")}>{names[day]}</span>
                    </label>
                    {hours.closed ? (
                      <span className="text-soft">Closed</span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <Input type="time" required value={hours.start} onChange={(event) => setDay(day, { start: event.target.value })} aria-label={`${names[day]} opens`} className="num h-9 w-[8.5rem] max-sm:w-[7.75rem]" />
                        <span className="text-soft">to</span>
                        <Input type="time" required value={hours.end} onChange={(event) => setDay(day, { end: event.target.value })} aria-label={`${names[day]} closes`} className="num h-9 w-[8.5rem] max-sm:w-[7.75rem]" />
                        {hours.start > hours.end && <span className="text-xs text-soft">next day</span>}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            {firstOpen && (
              <Button variant="ghost" size="sm" className="mt-2" onClick={copyToAll}>
                <CopyCheck /> Use {names[firstOpen]}&rsquo;s times every day
              </Button>
            )}
            {errors.hours && <p className="mt-2 text-xs font-medium text-danger-ink">{errors.hours}</p>}
            <Field
              label="Message while you're closed"
              className="mt-6"
              hint="Sent instead of the assistant's reply when you're closed, unless one of your rules answers first. Leave it empty and the assistant keeps selling around the clock."
            >
              {(control) => (
                <Textarea
                  {...control}
                  value={form.outOfOfficeMessage}
                  maxLength={1000}
                  onChange={(event) => setForm((now) => ({ ...now, outOfOfficeMessage: event.target.value }))}
                  placeholder="We're closed right now and open again at 10 am. Leave your question and we'll reply first thing."
                />
              )}
            </Field>
          </div>
        )}
        <Button type="submit" className="mt-6" loading={pending}>
          Save
        </Button>
      </Section>
    </form>
  );
}
