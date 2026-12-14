"use client";

import { Inbox as InboxIcon, Sparkles, UserRound } from "lucide-react";
import { Time } from "@/components/app/store-context";
import { Button } from "@/components/ui/button";
import { Avatar, EmptyState, Skeleton } from "@/components/ui/display";
import type { InboxView, ThreadSummary } from "@/lib/queries/inbox";
import { cn } from "@/lib/utils";

const empty: Record<InboxView, { title: string; text: string }> = {
  open: { title: "No open chats", text: "New customers show up here the moment they message you." },
  "needs-person": { title: "Nobody is waiting", text: "The assistant has every open chat covered." },
  mine: { title: "You have no chats", text: "Take one over, or reply to a customer, and it lands here." },
  resolved: { title: "Nothing finished yet", text: "Chats you mark as done are kept here." },
};

export function ThreadList({
  threads,
  view,
  search,
  selected,
  hasMore,
  onSelect,
  onMore,
}: {
  threads: ThreadSummary[] | undefined;
  view: InboxView;
  search: string;
  selected: string | null;
  hasMore: boolean;
  onSelect: (id: string) => void;
  onMore: () => void;
}) {
  if (!threads) {
    return (
      <div className="space-y-2 p-3">
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-[4.5rem]" />
        ))}
      </div>
    );
  }
  if (threads.length === 0) {
    return (
      <EmptyState icon={InboxIcon} title={search ? "No matching chats" : empty[view].title}>
        {search ? "Try a name or part of a phone number." : empty[view].text}
      </EmptyState>
    );
  }
  return (
    <ul className="p-2">
      {threads.map((thread) => (
        <li key={thread.id}>
          <Row thread={thread} selected={thread.id === selected} onSelect={() => onSelect(thread.id)} />
        </li>
      ))}
      {hasMore && (
        <li className="p-2 text-center">
          <Button variant="ghost" size="sm" onClick={onMore}>
            Show more
          </Button>
        </li>
      )}
    </ul>
  );
}

function Row({ thread, selected, onSelect }: { thread: ThreadSummary; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected || undefined}
      className={cn("flex w-full gap-3 rounded-xl px-2.5 py-3 text-left transition-colors", selected ? "bg-sunken" : "hover:bg-sunken/60")}
    >
      <span className="relative h-fit">
        <Avatar name={thread.name} className={cn("size-10", selected && "bg-line")} />
        <Holder thread={thread} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={cn("min-w-0 flex-1 truncate", thread.unread ? "font-bold" : "font-semibold")}>{thread.name}</span>
          <Time at={thread.lastAt} className={cn("num shrink-0 text-xs", thread.unread ? "font-semibold text-ink" : "text-faint")} />
        </span>
        <span className="mt-0.5 flex items-center gap-2">
          <span className={cn("min-w-0 flex-1 truncate", thread.unread ? "text-ink" : "text-soft")}>
            {thread.lastFrom && thread.lastFrom !== "CUSTOMER" && <span className="text-faint">You: </span>}
            {thread.preview || "No messages yet"}
          </span>
          {thread.unread > 0 && (
            <span className="num flex h-[1.125rem] min-w-[1.125rem] shrink-0 items-center justify-center rounded-full bg-ink px-1 text-2xs font-bold text-surface">
              {thread.unread}
              <span className="sr-only"> unread</span>
            </span>
          )}
        </span>
        {thread.waitingSince && (
          <span className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-rani-ink">
            <span className="min-w-0 truncate">
              {thread.assignee ? `Waiting for ${thread.assignee.name.split(" ")[0]}` : thread.reason || "Asked for a person"}
            </span>
            <span className="shrink-0 font-medium">
              · <Time at={thread.waitingSince} />
            </span>
          </span>
        )}
      </span>
    </button>
  );
}

/** Who has this chat, on the corner of the customer's picture. */
function Holder({ thread }: { thread: ThreadSummary }) {
  const label = thread.assignee ? `With ${thread.assignee.name}` : thread.withPerson ? "Needs a person" : "With the assistant";
  return (
    <span
      title={label}
      className={cn(
        "absolute -bottom-0.5 -right-1 flex size-[1.125rem] items-center justify-center rounded-full ring-2 ring-surface",
        thread.withPerson ? "bg-rani-solid text-rani-on" : "bg-primary text-primary-on",
      )}
    >
      {thread.withPerson ? <UserRound className="size-2.5" strokeWidth={2.5} aria-hidden /> : <Sparkles className="size-2.5" strokeWidth={2.5} aria-hidden />}
      <span className="sr-only">{label}</span>
    </span>
  );
}
