"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { formatDuration } from "@/lib/time";
import { Clock3, SendHorizontal, Sparkles } from "lucide-react";
import { Time } from "@/components/app/store-context";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/overlay";
import { send, useAction } from "@/lib/client";
import type { Thread } from "@/lib/queries/inbox";
import { BillDialog } from "./bill-dialog";

/** Half-written replies survive moving between chats. */
const drafts = new Map<string, string>();

export function Composer({ thread, onSend, onChanged }: { thread: Thread; onSend: (text: string) => Promise<boolean>; onChanged: () => void }) {
  const [text, setText] = useState(() => drafts.get(thread.id) ?? "");
  const box = useRef<HTMLTextAreaElement>(null);
  const { pending: drafting, run } = useAction();

  useEffect(() => {
    if (text) drafts.set(thread.id, text);
    else drafts.delete(thread.id);
    const element = box.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 200)}px`;
  }, [text, thread.id]);

  if (!thread.replyUntil) return <WindowClosed thread={thread} />;

  const submit = async () => {
    const message = text.trim();
    if (!message) return;
    setText("");
    if (!(await onSend(message))) setText((now) => now || message);
    box.current?.focus();
  };
  const suggest = async () => {
    const instruction = text.trim().slice(0, 300) || undefined;
    const result = await run(() => send<{ draft: string }>("POST", `/api/inbox/${thread.id}/draft`, { instruction }));
    if (!result) return;
    setText(result.value.draft);
    box.current?.focus();
  };
  const remaining = new Date(thread.replyUntil).getTime() - Date.now();

  return (
    <div className="border-t border-line bg-surface p-3">
      <div className="rounded-xl border border-line-strong bg-surface focus-within:border-rani focus-within:ring-1 focus-within:ring-rani">
        <textarea
          ref={box}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // On a phone's keyboard, Enter should start a new line.
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || matchMedia("(pointer: coarse)").matches) return;
            event.preventDefault();
            void submit();
          }}
          rows={1}
          maxLength={4096}
          placeholder={`Write to ${thread.name.split(" ")[0]}`}
          aria-label={`Message to ${thread.name}`}
          className="block max-h-52 w-full resize-none bg-transparent px-3.5 pb-1 pt-3 leading-relaxed outline-none placeholder:text-faint focus-visible:ring-0 focus-visible:ring-offset-0"
        />
        <div className="flex items-center gap-1 px-2 pb-2">
          <Tooltip label={text.trim() ? "Turns your note into a full reply" : "Writes a reply for you to check"}>
            <Button variant="ghost" size="sm" onClick={suggest} loading={drafting} className="text-leaf-ink hover:bg-leaf-tint hover:text-leaf-ink">
              {!drafting && <Sparkles />} {text.trim() ? "Finish this" : "Suggest a reply"}
            </Button>
          </Tooltip>
          <BillDialog conversationId={thread.id} customer={thread.name} onSent={onChanged} />
          <span className="flex-1" />
          {remaining < 4 * 60 * 60 * 1000 && !thread.isTest && (
            <Tooltip label="WhatsApp only accepts replies within 24 hours of the customer's last message.">
              <span className="num hidden items-center gap-1 text-xs font-medium text-gold-ink sm:flex" tabIndex={0}>
                <Clock3 className="size-3.5" aria-hidden /> {formatDuration(remaining)} left to reply
              </span>
            </Tooltip>
          )}
          <Button variant="rani" size="icon" onClick={submit} disabled={!text.trim()} aria-label="Send message">
            <SendHorizontal />
          </Button>
        </div>
      </div>
    </div>
  );
}

function WindowClosed({ thread }: { thread: Thread }) {
  const last = [...thread.messages].reverse().find((m) => m.origin === "CUSTOMER");
  return (
    <div className="flex items-start gap-3 border-t border-line bg-sunken/60 px-5 py-4">
      <Clock3 className="mt-0.5 size-4 shrink-0 text-faint" aria-hidden />
      <p className="text-soft">
        <b className="font-semibold text-ink">You can&rsquo;t reply here right now.</b> WhatsApp only allows it within 24 hours of a customer&rsquo;s last message
        {last && (
          <>
            , and {thread.name.split(" ")[0]} last wrote on <Time at={last.at} as="datetime" />
          </>
        )}
        . It reopens as soon as they write. To reach them first, send a{" "}
        <Link href="/campaigns/new" className="font-semibold text-ink underline underline-offset-2">
          campaign with an approved template
        </Link>
        .
      </p>
    </div>
  );
}
