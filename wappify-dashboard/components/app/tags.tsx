"use client";

import { useState } from "react";
import { Check, Plus, Tag as TagIcon } from "lucide-react";
import useSWR from "swr";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay";
import { send, useAction } from "@/lib/client";
import { tagColours } from "@/lib/schemas";
import { cn } from "@/lib/utils";

export interface Tag {
  id: string;
  name: string;
  color: string;
}

export function TagChip({ tag, className }: { tag: Tag; className?: string }) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full border border-line-strong px-2 py-0.5 text-xs font-medium", className)}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: tag.color }} aria-hidden />
      <span className="truncate">{tag.name}</span>
    </span>
  );
}

export const useTags = () => useSWR<Tag[]>("/api/tags");

/** Makes a tag, or explains why it couldn't. */
export function NewTag({ onCreated }: { onCreated: (tag: Tag) => void }) {
  const { data: tags, mutate } = useTags();
  const { pending, run } = useAction();
  const [name, setName] = useState("");

  const create = async () => {
    const color = tagColours[(tags?.length ?? 0) % tagColours.length];
    const created = await run(() => send<Tag>("POST", "/api/tags", { name, color }));
    if (!created) return;
    setName("");
    await mutate();
    onCreated(created.value);
  };
  return (
    <form
      className="flex gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void create();
      }}
    >
      <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="New tag" aria-label="New tag name" maxLength={32} className="h-8 text-xs" />
      <Button type="submit" size="icon-sm" variant="secondary" loading={pending} disabled={!name.trim()} aria-label="Create tag">
        {!pending && <Plus />}
      </Button>
    </form>
  );
}

export function TagPicker({ chosen, onToggle }: { chosen: Tag[]; onToggle: (tag: Tag, on: boolean) => void }) {
  const { data: tags } = useTags();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-strong px-2 py-0.5 text-xs font-medium text-soft hover:border-solid hover:text-ink"
        >
          <TagIcon className="size-3" aria-hidden /> Tag
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-1.5">
        <div className="max-h-56 overflow-y-auto">
          {tags?.map((tag) => {
            const on = chosen.some((t) => t.id === tag.id);
            return (
              <button
                key={tag.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => onToggle(tag, !on)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-sunken"
              >
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: tag.color }} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{tag.name}</span>
                {on && <Check className="size-4 text-primary" aria-hidden />}
              </button>
            );
          })}
        </div>
        <div className="mt-1 border-t border-line px-1 pb-0.5 pt-2">
          <NewTag onCreated={(tag) => onToggle(tag, true)} />
        </div>
      </PopoverContent>
    </Popover>
  );
}
