"use client";

import { Fragment, useEffect } from "react";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, MoreHorizontal, PanelRight, RotateCcw, Sparkles, UserRound } from "lucide-react";
import useSWR from "swr";
import { useLive } from "@/components/app/pulse";
import { Time, useStore } from "@/components/app/store-context";
import { TagChip, TagPicker, type Tag } from "@/components/app/tags";
import { Bubble, startsRun } from "@/components/chat/bubble";
import { Button } from "@/components/ui/button";
import { Avatar, EmptyState, Skeleton } from "@/components/ui/display";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from "@/components/ui/overlay";
import { send, useAction } from "@/lib/client";
import type { Thread, ThreadMessage } from "@/lib/queries/inbox";
import type { TeamMember } from "@/lib/queries/team";
import { dayKey, formatDay } from "@/lib/time";
import { cn } from "@/lib/utils";
import { Composer } from "./composer";

const PAGE = 60;
const orderLink = /\/pay\/([0-9a-f-]{36})/;

type Change =
  | { action: "read" | "take-over" | "hand-back" | "resolve" | "reopen" }
  | { action: "assign"; memberId: string | null };

/** Mount with `key={id}`, so nothing carries over from the last customer. */
export function ThreadView({
  id,
  initial,
  onBack,
  onDetails,
  onChanged,
}: {
  id: string;
  initial: Thread | null;
  onBack: () => void;
  onDetails: () => void;
  onChanged: () => void;
}) {
  const { user } = useStore();
  const { run } = useAction();
  const [take, setTake] = useState(PAGE);
  const key = (size: number) => `/api/inbox/${id}${size > PAGE ? `?take=${size}` : ""}`;
  const { data: thread, error, mutate } = useLive<Thread>(key(take), initial ? { key: key(PAGE), data: initial } : undefined);

  const unread = thread?.unread ?? 0;
  useEffect(() => {
    if (unread > 0 && !document.hidden) void send("PATCH", `/api/inbox/${id}`, { action: "read" }).then(onChanged, () => undefined);
  }, [id, unread, onChanged]);

  if (!thread) {
    return error ? (
      <EmptyState icon={UserRound} title="We couldn't open this chat" className="m-auto" action={<Button variant="secondary" onClick={onBack}>Back to the inbox</Button>}>
        {error.message}
      </EmptyState>
    ) : (
      <div className="flex-1 space-y-4 p-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-16 w-1/2" />
        <Skeleton className="ml-auto h-24 w-1/2" />
        <Skeleton className="h-12 w-1/3" />
      </div>
    );
  }

  const change = async (body: Change, success?: string) => {
    const result = await run(() => send<Thread>("PATCH", `/api/inbox/${id}`, body), success);
    if (!result) return;
    await mutate((now) => ({ ...result.value, messages: now?.messages ?? result.value.messages, hasEarlier: now?.hasEarlier ?? false }));
    onChanged();
  };
  const sendMessage = async (text: string): Promise<boolean> => {
    const sending: ThreadMessage = {
      id: `sending-${Date.now()}`,
      origin: "AGENT",
      type: "TEXT",
      content: text,
      hasMedia: false,
      status: "QUEUED",
      errorCode: null,
      author: user.name,
      at: new Date().toISOString(),
    };
    const result = await run(() =>
      mutate(
        async () => {
          const next = await send<Thread>("POST", `/api/inbox/${id}/messages`, { body: text });
          // The answer holds the newest page; keep any older messages already on screen.
          const known = new Set(next.messages.map((m) => m.id));
          return { ...next, hasEarlier: thread.hasEarlier, messages: [...thread.messages.filter((m) => !known.has(m.id)), ...next.messages] };
        },
        { optimisticData: { ...thread, withPerson: true, messages: [...thread.messages, sending] }, rollbackOnError: true, revalidate: false },
      ),
    );
    onChanged();
    return Boolean(result);
  };
  const toggleTag = async (tag: Tag, on: boolean) => {
    const tags = on ? [...thread.tags, tag] : thread.tags.filter((t) => t.id !== tag.id);
    await mutate({ ...thread, tags }, { revalidate: false });
    await run(() => send("PUT", `/api/inbox/${id}/tags`, { tagId: tag.id, on }));
    onChanged();
  };

  return (
    <>
      <header className="flex items-center gap-3 border-b border-line px-3 py-2.5 sm:px-4">
        <Button variant="ghost" size="icon-sm" onClick={onBack} className="md:hidden" aria-label="Back to chats">
          <ArrowLeft />
        </Button>
        <Avatar name={thread.name} className="max-sm:hidden" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-bold leading-tight">{thread.name}</h2>
          <div className="mt-1 flex items-center gap-1.5">
            <span className="num shrink-0 text-xs text-soft max-sm:hidden">{thread.phone}</span>
            {thread.tags.map((tag) => (
              <TagChip key={tag.id} tag={tag} className="max-lg:last-of-type:hidden max-sm:hidden" />
            ))}
            <TagPicker chosen={thread.tags} onToggle={toggleTag} />
          </div>
        </div>
        {thread.status === "RESOLVED" ? (
          <Button variant="secondary" size="sm" onClick={() => change({ action: "reopen" })}>
            <RotateCcw /> Reopen
          </Button>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => change({ action: "resolve" }, "Marked as done")}>
            <Check /> Done
          </Button>
        )}
        <AssignMenu thread={thread} onAssign={(memberId) => change({ action: "assign", memberId })} />
        <Button variant="ghost" size="icon-sm" onClick={onDetails} className="xl:hidden" aria-label="Customer details">
          <PanelRight />
        </Button>
      </header>

      <Messages thread={thread} onEarlier={() => setTake(take + PAGE)} />
      <Holder thread={thread} onChange={change} />
      <Composer thread={thread} onSend={sendMessage} onChanged={() => void mutate()} />
    </>
  );
}

/** Laid out bottom-up, so the browser keeps the newest message in view by itself. */
function Messages({ thread, onEarlier }: { thread: Thread; onEarlier: () => void }) {
  const { timezone } = useStore().org;
  const { messages } = thread;
  return (
    <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto bg-canvas/70" tabIndex={0} aria-label="Messages" role="log">
      <div className="mx-auto w-full max-w-3xl px-4 pb-4 pt-2 sm:px-6">
        {thread.hasEarlier && (
          <div className="py-2 text-center">
            <Button variant="ghost" size="sm" onClick={onEarlier}>
              Show earlier messages
            </Button>
          </div>
        )}
        {messages.map((message, index) => {
          const newDay = index === 0 || dayKey(messages[index - 1].at, timezone) !== dayKey(message.at, timezone);
          const order = message.origin !== "CUSTOMER" ? orderLink.exec(message.content)?.[1] : undefined;
          return (
            <Fragment key={message.id}>
              {newDay && (
                <p className="sticky top-2 z-10 mx-auto my-4 w-fit rounded-full bg-surface px-3 py-1 text-xs font-semibold text-soft shadow-card ring-1 ring-line">
                  {formatDay(message.at, timezone)}
                </p>
              )}
              <Bubble
                message={message}
                time={<Time at={message.at} as="time" />}
                showSender={newDay || startsRun(messages, index)}
                action={
                  order && (
                    <Link href={`/orders?order=${order}`} className="mt-1 px-1 text-xs font-semibold text-gold-ink underline underline-offset-2">
                      Open this bill
                    </Link>
                  )
                }
              />
            </Fragment>
          );
        })}
        {messages.length === 0 && <p className="py-16 text-center text-soft">No messages yet.</p>}
      </div>
    </div>
  );
}

/** Always says who answers next, because two voices in one chat is what loses a sale. */
function Holder({ thread, onChange }: { thread: Thread; onChange: (body: Change) => Promise<void> }) {
  const { member } = useStore();
  if (thread.status === "RESOLVED") {
    return <Strip tone="none">This chat is done. If they write again, the assistant answers first.</Strip>;
  }
  if (!thread.withPerson) {
    return (
      <Strip tone="leaf" action={<Button variant="secondary" size="sm" onClick={() => onChange({ action: "take-over" })}>Take over</Button>}>
        <Sparkles className="size-4 shrink-0" aria-hidden />
        <span>
          <b className="font-bold">The assistant has this chat.</b> Write a reply and it&rsquo;s yours.
        </span>
      </Strip>
    );
  }
  const mine = thread.assignee?.id === member.id;
  return (
    <Strip
      tone="rani"
      action={
        <>
          {!mine && (
            <Button variant="rani" size="sm" onClick={() => (thread.assignee ? onChange({ action: "assign", memberId: member.id }) : onChange({ action: "take-over" }))}>
              Take over
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => onChange({ action: "hand-back" })}>
            Hand back
          </Button>
        </>
      }
    >
      <UserRound className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0">
        {thread.assignee ? (
          <>
            <b className="font-bold">{mine ? "You have this chat." : `${thread.assignee.name} has this chat.`}</b> The assistant stays quiet.
          </>
        ) : (
          <>
            <b className="font-bold">
              Waiting for a person{thread.waitingSince && <> for <Time at={thread.waitingSince} /></>}.
            </b>{" "}
            {thread.reason}
          </>
        )}
      </span>
    </Strip>
  );
}

function Strip({ tone, action, children }: { tone: "leaf" | "rani" | "none"; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2",
        { leaf: "bg-leaf-tint text-leaf-ink", rani: "bg-rani-tint text-rani-ink", none: "bg-sunken text-soft" }[tone],
      )}
    >
      <p className="flex min-w-0 flex-1 basis-52 items-center gap-2.5">{children}</p>
      {action && <div className="flex gap-2">{action}</div>}
    </div>
  );
}

function AssignMenu({ thread, onAssign }: { thread: Thread; onAssign: (memberId: string | null) => void }) {
  const { member } = useStore();
  const { data: team } = useSWR<TeamMember[]>("/api/team");
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Assign this chat">
          <MoreHorizontal />
        </Button>
      </MenuTrigger>
      <MenuContent align="end" className="w-56">
        <MenuLabel>Assign to</MenuLabel>
        {team
          ?.filter((person) => person.joined)
          .map((person) => (
            <MenuItem key={person.id} onSelect={() => onAssign(person.id)}>
              <Avatar name={person.name} image={person.image} className="size-6 text-2xs" />
              <span className="min-w-0 flex-1 truncate">{person.id === member.id ? "Me" : person.name}</span>
              {thread.assignee?.id === person.id && <Check aria-label="Has this chat" />}
            </MenuItem>
          ))}
        {thread.assignee && <MenuItem onSelect={() => onAssign(null)}>Nobody in particular</MenuItem>}
      </MenuContent>
    </Menu>
  );
}
