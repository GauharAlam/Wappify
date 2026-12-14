"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { CornerDownLeft, Package, ReceiptIndianRupee, Search, UserRound, type LucideIcon } from "lucide-react";
import useSWR from "swr";
import type { SearchResult } from "@/app/api/search/route";
import { cn } from "@/lib/utils";
import { navigation, settingsItem } from "./nav";

const kinds: Record<SearchResult["kind"], { label: string; icon: LucideIcon }> = {
  customer: { label: "Customers", icon: UserRound },
  order: { label: "Orders", icon: ReceiptIndianRupee },
  product: { label: "Products", icon: Package },
};

interface Entry {
  key: string;
  group: string;
  title: string;
  detail?: string;
  href: string;
  icon: LucideIcon;
}

const pages: Entry[] = [...navigation, settingsItem].map((item) => ({
  key: item.href,
  group: "Go to",
  title: item.label,
  href: item.href,
  icon: item.icon,
}));

/** Find any customer, order, product or page from anywhere. Opens with ⌘K or Ctrl K. */
export function CommandSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      onOpenChange(!open);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0A120E]/50 animate-in fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby=""
          className="fixed inset-x-3 top-[10dvh] z-50 mx-auto flex max-h-[70dvh] max-w-xl flex-col overflow-hidden rounded-2xl bg-surface shadow-pop outline-none duration-150 animate-in fade-in-0 zoom-in-95"
        >
          <DialogPrimitive.Title className="sr-only">Search</DialogPrimitive.Title>
          <Palette onClose={() => onOpenChange(false)} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const listId = useId();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 150);
    return () => clearTimeout(timer);
  }, [text]);

  const { data: found, isLoading } = useSWR<SearchResult[]>(query ? `/api/search?q=${encodeURIComponent(query)}` : null);

  const entries = useMemo<Entry[]>(() => {
    const wanted = text.trim().toLowerCase();
    const matches = pages.filter((page) => page.title.toLowerCase().includes(wanted));
    if (!wanted) return matches;
    return [
      ...(found ?? []).map((result) => ({
        key: `${result.kind}-${result.id}`,
        group: kinds[result.kind].label,
        title: result.title,
        detail: result.detail,
        href: result.href,
        icon: kinds[result.kind].icon,
      })),
      ...matches,
    ];
  }, [text, found]);

  const selected = Math.min(active, entries.length - 1);
  const open = (entry: Entry | undefined) => {
    if (!entry) return;
    onClose();
    router.push(entry.href);
  };

  useEffect(() => {
    document.getElementById(`${listId}-${selected}`)?.scrollIntoView({ block: "nearest" });
  }, [listId, selected]);

  return (
    <>
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search className="size-4 shrink-0 text-faint" aria-hidden />
        <input
          autoFocus
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            if (step && entries.length) {
              event.preventDefault();
              setActive((selected + step + entries.length) % entries.length);
            } else if (event.key === "Enter") {
              event.preventDefault();
              open(entries[selected]);
            }
          }}
          placeholder="Find a customer, order or product"
          aria-label="Search"
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={entries.length ? `${listId}-${selected}` : undefined}
          className="h-14 w-full bg-transparent text-base outline-none placeholder:text-faint focus-visible:ring-0 focus-visible:ring-offset-0"
        />
        <kbd className="hidden rounded border border-line px-1.5 text-2xs font-semibold text-faint sm:block">esc</kbd>
      </div>
      <div id={listId} role="listbox" aria-label="Results" className="overflow-y-auto p-2">
        {entries.map((entry, index) => (
          <div key={entry.key} role="presentation">
            {entry.group !== entries[index - 1]?.group && (
              <p className="px-3 pb-1 pt-2.5 text-xs font-semibold text-faint" role="presentation">
                {entry.group}
              </p>
            )}
            <div
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === selected}
              onMouseMove={() => setActive(index)}
              onClick={() => open(entry)}
              className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5", index === selected && "bg-sunken")}
            >
              <entry.icon className="size-4 shrink-0 text-faint" aria-hidden />
              <span className="min-w-0 flex-1 truncate font-medium">{entry.title}</span>
              {entry.detail && <span className="num shrink-0 text-xs text-soft">{entry.detail}</span>}
              {index === selected && <CornerDownLeft className="size-3.5 shrink-0 text-faint" aria-hidden />}
            </div>
          </div>
        ))}
        {entries.length === 0 && (
          <p className="px-3 py-10 text-center text-soft" role="status">
            {isLoading || query !== text.trim() ? "Searching…" : `Nothing matches “${text.trim()}”.`}
          </p>
        )}
      </div>
    </>
  );
}
