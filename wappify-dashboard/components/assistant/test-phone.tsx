"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, SendHorizontal, UserRound } from "lucide-react";
import useSWR from "swr";
import type { TestChat } from "@/app/api/test-chat/route";
import { Time, useStore } from "@/components/app/store-context";
import { Bubble, startsRun } from "@/components/chat/bubble";
import { Phone } from "@/components/chat/phone";
import { Button } from "@/components/ui/button";
import { send, useAction } from "@/lib/client";
import type { ThreadMessage } from "@/lib/queries/inbox";
import { cn } from "@/lib/utils";

const KEY = "/api/test-chat";
/** Long enough for the real assistant to look things up; after that something is wrong. */
const PATIENCE_MS = 25_000;

/** Talks to the store exactly as a customer would, through the same queue, rules and assistant. */
export function TestPhone({ samples, offline, className }: { samples: string[]; offline: boolean; className?: string }) {
  const { org } = useStore();
  const { run } = useAction();
  const [text, setText] = useState("");
  const [sent, setSent] = useState<{ text: string; at: number; after: number } | null>(null);
  const body = useRef<HTMLDivElement>(null);

  const { data: chat, mutate } = useSWR<TestChat>(KEY, { refreshInterval: sent ? 600 : 0 });
  const messages = chat?.messages ?? [];
  const latest = messages.at(-1);
  // Our own message is stored first, then the answer to it.
  const answered = sent !== null && messages.length > sent.after + 1 && latest?.origin !== "CUSTOMER";
  const stored = sent !== null && messages.length > sent.after;

  useEffect(() => {
    if (!sent) return;
    if (answered || (stored && chat?.withPerson)) return setSent(null);
    const timer = setTimeout(() => setSent(null), Math.max(0, sent.at + PATIENCE_MS - Date.now()));
    return () => clearTimeout(timer);
  }, [sent, answered, stored, chat?.withPerson]);

  const shown: ThreadMessage[] =
    sent && !stored
      ? [...messages, { id: "sending", origin: "CUSTOMER", type: "TEXT", content: sent.text, hasMedia: false, status: "QUEUED", errorCode: null, author: null, at: new Date(sent.at).toISOString() }]
      : messages;

  useEffect(() => {
    body.current?.scrollTo({ top: body.current.scrollHeight, behavior: "smooth" });
  }, [shown.length, sent]);

  const say = async (message: string) => {
    if (!message.trim() || sent) return;
    setText("");
    setSent({ text: message.trim(), at: Date.now(), after: messages.length });
    if (!(await run(() => send("POST", KEY, { text: message.trim() })))) {
      setSent(null);
      setText(message);
    }
  };
  const restart = async () => {
    setSent(null);
    if (await run(() => send("DELETE", KEY))) await mutate();
  };
  const handBack = async () => {
    if (await run(() => send("PATCH", `/api/inbox/${chat!.conversationId}`, { action: "hand-back" }))) await mutate();
  };

  return (
    <div className={className}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-bold">Try it</h2>
          <p className="text-xs text-soft">You&rsquo;re the customer here.</p>
        </div>
        {messages.length > 0 && (
          <Button variant="ghost" size="sm" onClick={restart}>
            <RotateCcw /> Start over
          </Button>
        )}
      </div>
      <Phone
        store={org.name}
        logo={org.logoUrl}
        subtitle={sent && stored ? "typing…" : "Business account"}
        bodyRef={body}
        className="h-[min(38rem,calc(100dvh-11rem))]"
        footer={
          <form
            className="flex items-center gap-2 bg-canvas p-2"
            onSubmit={(event) => {
              event.preventDefault();
              void say(text);
            }}
          >
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={1000}
              placeholder="Message"
              aria-label="Message the assistant"
              className="h-10 min-w-0 flex-1 rounded-full border border-line-strong bg-surface px-4 text-sm outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-offset-0"
            />
            <Button type="submit" size="icon" className="size-10 rounded-full" disabled={!text.trim() || Boolean(sent)} aria-label="Send">
              <SendHorizontal />
            </Button>
          </form>
        }
      >
        {shown.length === 0 && (
          <div className="my-auto px-2 text-center">
            <p className="font-semibold">Say hello, or tap a question</p>
            <div className="mt-3 flex flex-col items-center gap-1.5">
              {samples.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => void say(sample)}
                  className="rounded-full border border-line-strong bg-surface px-3.5 py-1.5 text-sm hover:border-primary hover:text-primary"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        )}
        {shown.map((message, index) => (
          <Bubble key={message.id} mirrored message={message} time={<Time at={message.at} as="time" />} showSender={startsRun(shown, index)} />
        ))}
        {sent && stored && <Typing />}
        {chat?.withPerson && !sent && (
          <div className="mt-4 rounded-xl bg-rani-tint px-3.5 py-3 text-rani-ink">
            <p className="flex gap-2 font-semibold">
              <UserRound className="mt-0.5 size-4 shrink-0" aria-hidden /> It asked for a person
            </p>
            <p className="mt-1 text-xs">{chat.reason}. The assistant stays quiet until someone hands the chat back.</p>
            <Button variant="secondary" size="sm" className="mt-2.5" onClick={handBack}>
              Hand it back
            </Button>
          </div>
        )}
      </Phone>
      {offline && (
        <p className="mt-3 text-xs text-soft">
          This demo is running without an AI model, so answers are basic. Add <code className="font-mono">OPENROUTER_API_KEY</code> to wappify-backend/.env and restart to talk to the real assistant.
        </p>
      )}
    </div>
  );
}

export function Typing({ className }: { className?: string }) {
  return (
    <span role="status" aria-label="Typing" className={cn("mt-3 flex w-fit gap-1 rounded-2xl rounded-bl-md bg-leaf-tint px-4 py-3", className)}>
      {[0, 1, 2].map((dot) => (
        <span key={dot} className="size-1.5 animate-blink rounded-full bg-leaf-ink" style={{ animationDelay: `${dot * 0.2}s` }} />
      ))}
    </span>
  );
}
