"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { ImageInput } from "@/components/app/image-input";
import { NewTag, TagChip, useTags } from "@/components/app/tags";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/overlay";
import { send, useAction } from "@/lib/client";
import type { StoreSettings } from "@/lib/queries/store";
import { Section } from "./section";
import { useSettings } from "./use-settings";

export function General({ settings, timezones }: { settings: StoreSettings; timezones: string[] }) {
  const { pending, errors, save } = useSettings();
  const [form, setForm] = useState({ name: settings.name, logoUrl: settings.logoUrl, timezone: settings.timezone });
  const set = (changes: Partial<typeof form>) => setForm((now) => ({ ...now, ...changes }));

  return (
    <>
      <Section title="Your store" description="Customers see the name and logo on bills and payment pages.">
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            void save(form);
          }}
        >
          <div>
            <p className="mb-1.5 font-semibold">Logo</p>
            <ImageInput value={form.logoUrl} onChange={(logoUrl) => set({ logoUrl })} label="logo" className="w-40 [&>div:first-child]:aspect-square" />
            {errors.logoUrl && <p className="mt-1.5 text-xs font-medium text-danger-ink">{errors.logoUrl}</p>}
          </div>
          <Field label="Store name" error={errors.name}>
            {(control) => <Input {...control} value={form.name} maxLength={100} onChange={(event) => set({ name: event.target.value })} />}
          </Field>
          <Field label="Timezone" hint="Used for opening hours, reports and every time you see here." error={errors.timezone}>
            {(control) => (
              <Select {...control} value={form.timezone} onChange={(event) => set({ timezone: event.target.value })}>
                {timezones.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone.replaceAll("_", " ")}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Button type="submit" loading={pending}>
            Save
          </Button>
        </form>
      </Section>
      <Tags />
    </>
  );
}

function Tags() {
  const { data: tags = [], mutate } = useTags();
  const { run } = useAction();
  return (
    <Section title="Tags" description="Labels for chats. Use them to filter customers and aim campaigns.">
      {tags.length > 0 && (
        <ul className="mb-4 divide-y divide-line rounded-xl border border-line">
          {tags.map((tag) => (
            <li key={tag.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <TagChip tag={tag} />
              <ConfirmDialog
                trigger={
                  <Button variant="ghost" size="icon-sm" aria-label={`Delete ${tag.name}`}>
                    <Trash2 />
                  </Button>
                }
                title={`Delete the ${tag.name} tag?`}
                description="It comes off every chat that has it. The chats themselves stay."
                action="Delete tag"
                onConfirm={async () => {
                  const done = await run(() => send("DELETE", `/api/tags/${tag.id}`));
                  if (done) await mutate();
                  return Boolean(done);
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="max-w-64">
        <NewTag onCreated={() => undefined} />
      </div>
    </Section>
  );
}
