"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, Sparkles, UserRound } from "lucide-react";
import { formatINR } from "@wappify/core";
import { Typing } from "@/components/assistant/test-phone";
import { Phone } from "@/components/chat/phone";
import { WhatsAppText } from "@/components/chat/text";
import { cn } from "@/lib/utils";

interface Said {
  by: "you" | "assistant" | "person";
  text: string;
  image?: string;
}
interface Moment {
  says: Said[];
  /** Printed on the bill. */
  adds?: { name: string; price: number };
  billed?: boolean;
  paid?: boolean;
  choices: { label: string; to: keyof typeof moments }[];
}

/*
 * Everything here is something the product does: prices come from the catalogue, a person can step in
 * and hand back, and a Razorpay payment confirms itself. The first choice is the one that plays alone.
 */
const moments = {
  price: {
    says: [
      { by: "you", text: "Price?", image: "/swatches/indigo-dabu.svg" },
      { by: "assistant", text: "The *Indigo Dabu Kurta* is ₹1,899. Hand-block printed cotton, S to XXL.\n\nShall I add one for you?" },
    ],
    choices: [
      { label: "Yes, one in M", to: "kurta" },
      { label: "Pune kitne din mein aayega?", to: "delivery" },
      { label: "Can I talk to someone?", to: "person" },
    ],
  },
  delivery: {
    says: [{ by: "assistant", text: "Pune 3 se 5 din mein pahunch jaata hai, aur ₹1,500 ke upar delivery free hai. Toh ispe free!\n\nEk add kar doon?" }],
    choices: [
      { label: "Haan, M size", to: "kurta" },
      { label: "Can I talk to someone?", to: "person" },
    ],
  },
  person: {
    says: [
      { by: "assistant", text: "Of course. I'm getting someone from the team." },
      { by: "person", text: "Hi, Meera here! What would you like to know?" },
    ],
    choices: [{ label: "Does it shrink?", to: "shrink" }],
  },
  shrink: {
    says: [{ by: "person", text: "A little, in the first wash. If you like it loose, go one size up. I'll let the assistant finish your order." }],
    choices: [{ label: "One in L then", to: "kurta" }],
  },
  kurta: {
    says: [{ by: "assistant", text: "Added. The *Kantha Stole* goes well with it, and it's ₹999. Want that too?" }],
    adds: { name: "Indigo Dabu Kurta", price: 1899 },
    choices: [
      { label: "Add the stole", to: "stole" },
      { label: "Just the kurta", to: "bill" },
    ],
  },
  stole: {
    says: [{ by: "assistant", text: "Done. That's *₹2,898* with free delivery. Here's your bill 🧾" }],
    adds: { name: "Kantha Stole", price: 999 },
    billed: true,
    choices: [{ label: "Pay ₹2,898", to: "paid" }],
  },
  bill: {
    says: [{ by: "assistant", text: "Sure. That's *₹1,899* with free delivery. Here's your bill 🧾" }],
    billed: true,
    choices: [{ label: "Pay ₹1,899", to: "paid" }],
  },
  paid: {
    says: [{ by: "assistant", text: "Payment received, thank you! We'll message you here when it ships." }],
    paid: true,
    choices: [],
  },
} as const satisfies Record<string, Omit<Moment, "choices"> & { choices: readonly { label: string; to: string }[] }>;

type Key = keyof typeof moments;
const at = (key: Key) => moments[key] as unknown as Moment;

const THINK = 900;
const BETWEEN = 1100;
const READ = 2600;

export function ChatDemo() {
  const [path, setPath] = useState<Key[]>(["price"]);
  const [said, setSaid] = useState<Said[]>(at("price").says);
  const [typing, setTyping] = useState(false);
  const [pressed, setPressed] = useState<string | null>(null);
  /** It plays by itself until the visitor joins in, and only once. */
  const [alone, setAlone] = useState(true);
  const [paused, setPaused] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const body = useRef<HTMLDivElement>(null);

  const moment = at(path[path.length - 1]);
  const settled = !typing;

  const later = (work: () => void, ms: number) => timers.current.push(setTimeout(work, ms));
  const stop = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => stop, []);

  const choose = (choice: Moment["choices"][number]) => {
    stop();
    setPressed(null);
    setSaid((now) => [...now, { by: "you", text: choice.label }]);
    setTyping(true);
    const next = at(choice.to);
    next.says.forEach((line, index) =>
      later(() => {
        setSaid((now) => [...now, line]);
        if (index === 0) setPath((now) => [...now, choice.to]);
        if (index === next.says.length - 1) setTyping(false);
      }, THINK + index * BETWEEN),
    );
  };
  const restart = () => {
    stop();
    setPath(["price"]);
    setSaid(at("price").says);
    setTyping(false);
    setAlone(false);
  };

  useEffect(() => {
    if (!alone || paused || !settled || moment.choices.length === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const first = moment.choices[0];
    const press = setTimeout(() => setPressed(first.label), READ);
    const go = setTimeout(() => choose(first), READ + 350);
    return () => {
      clearTimeout(press);
      clearTimeout(go);
      setPressed(null);
    };
    // `choose` only touches state setters and refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alone, paused, settled, moment]);

  useEffect(() => {
    body.current?.scrollTo({ top: body.current.scrollHeight, behavior: "smooth" });
  }, [said.length, typing]);

  const lines = path.flatMap((key) => at(key).adds ?? []);
  const billed = path.some((key) => at(key).billed);
  const paid = path.some((key) => at(key).paid);
  const withPerson = path.at(-1) === "person" || path.at(-1) === "shrink";

  return (
    <div
      className="mx-auto flex w-full max-w-[22rem] flex-col items-center sm:max-w-[38rem] sm:flex-row sm:items-end sm:justify-center"
      onPointerEnter={(event) => event.pointerType === "mouse" && setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Phone
        store="Gulmohar"
        bodyRef={body}
        subtitle={typing ? "typing…" : withPerson ? "Meera is with you" : "Business account"}
        className="relative z-10 h-[36rem] w-full max-w-[21.5rem] shrink-0 text-[0.9375rem]"
        footer={
          <div className="flex min-h-[10.75rem] flex-col justify-center bg-canvas px-3 pb-3 pt-1">
            <p className="mb-2 text-center text-xs font-semibold text-soft">{paid ? "That's the whole thing" : "You're the customer. Tap a reply"}</p>
            <div className="flex flex-col gap-1.5">
              {paid && (
                <button type="button" onClick={restart} className="inline-flex h-9 items-center justify-center gap-2 rounded-full border border-line-strong bg-surface font-semibold text-primary transition-colors hover:border-primary">
                  <RotateCcw className="size-4" aria-hidden /> Start again
                </button>
              )}
              {settled &&
                moment.choices.map((choice) => (
                  <button
                    key={choice.label}
                    type="button"
                    onClick={() => {
                      setAlone(false);
                      choose(choice);
                    }}
                    className={cn(
                      "h-9 animate-rise rounded-full border border-line-strong bg-surface px-4 font-semibold text-primary transition-colors hover:border-primary hover:bg-leaf-tint",
                      pressed === choice.label && "border-primary bg-primary text-white",
                    )}
                  >
                    {choice.label}
                  </button>
                ))}
            </div>
          </div>
        }
      >
        <div className="mt-auto" role="log" aria-live={alone ? "off" : "polite"} aria-label="Sample chat with a store">
          {said.map((line, index) => (
            <Said key={index} line={line} first={said[index - 1]?.by !== line.by} />
          ))}
          {typing && <Typing />}
        </div>
      </Phone>

      <Printer lines={lines} billed={billed} paid={paid} />
    </div>
  );
}

function Said({ line, first }: { line: Said; first: boolean }) {
  const you = line.by === "you";
  const person = line.by === "person";
  return (
    <div className={cn("flex animate-rise flex-col", you ? "items-end" : "items-start", first ? "mt-3" : "mt-1")}>
      {first && !you && (
        <p className={cn("mb-1 flex items-center gap-1 px-1 text-xs font-semibold", person ? "text-rani-ink" : "text-leaf-ink")}>
          {person ? <UserRound className="size-3" aria-hidden /> : <Sparkles className="size-3" aria-hidden />}
          {person ? "Meera" : "Assistant"}
        </p>
      )}
      <div className={cn("max-w-[85%] rounded-2xl px-3.5 py-2 leading-snug", you ? "rounded-br-md border border-line bg-surface" : "rounded-bl-md", line.by === "assistant" && "bg-leaf-tint", person && "bg-rani-tint")}>
        {line.image && <img src={line.image} alt="Photo of an indigo block-print fabric" className="-mx-2 mb-1.5 mt-0.5 h-24 w-40 max-w-none rounded-xl object-cover" />}
        <WhatsAppText>{line.text}</WhatsAppText>
      </div>
    </div>
  );
}

/** Paper feeds up out of the slot, so the newest line is always the one nearest to it. */
function Printer({ lines, billed, paid }: { lines: { name: string; price: number }[]; billed: boolean; paid: boolean }) {
  const total = lines.reduce((sum, line) => sum + line.price, 0);
  return (
    <div className="relative -mt-4 flex h-[21rem] w-60 shrink-0 flex-col justify-end sm:-ml-3 sm:mb-10 sm:mt-0 sm:h-96 max-sm:pt-8" aria-hidden>
      <div className={cn("px-2 transition-transform duration-500", paid && "-translate-y-5 rotate-2")}>
        <div className="[filter:drop-shadow(0_10px_16px_rgb(14_42_29/0.22))]">
          <div className="bill relative px-4 pt-4 text-xs leading-5">
            <p className="text-center text-sm font-medium uppercase tracking-wide">Gulmohar</p>
            <p className="text-center opacity-70">{lines.length === 0 ? "New order" : "Bill #4F2A91C0"}</p>
            {lines.length > 0 && <div className="bill-rule mt-2.5" />}
            {lines.map((line) => (
              <Feed key={line.name}>
                <p className="flex justify-between gap-3 pt-2">
                  <span>{line.name}</span>
                  <span className="num">{formatINR(line.price)}</span>
                </p>
              </Feed>
            ))}
            {billed && (
              <>
                <Feed>
                  <p className="flex justify-between gap-3 pt-2">
                    <span>Delivery</span>
                    <span>Free</span>
                  </p>
                </Feed>
                <Feed>
                  <p className="mt-2.5 flex justify-between border-t border-dashed border-forest/30 pt-2.5 text-sm font-medium">
                    <span>TOTAL</span>
                    <span className="num">{formatINR(total)}</span>
                  </p>
                  <span className="block h-14" />
                </Feed>
              </>
            )}
            {paid && (
              <span className="absolute bottom-9 left-[4.5rem] animate-stamp rounded border-2 border-[#0B6B3F] px-2.5 py-0.5 font-display text-2xl font-extrabold uppercase tracking-wide text-[#0B6B3F] mix-blend-multiply">
                Paid
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="relative z-10 -mt-3 h-5 shrink-0 rounded-full bg-forest shadow-[0_6px_0_rgb(14_42_29/0.18)]">
        <span className={cn("absolute right-3 top-1/2 size-1.5 -translate-y-1/2 rounded-full", paid ? "bg-[#3DB57A]" : "animate-blink bg-marigold")} />
      </div>
    </div>
  );
}

const Feed = ({ children }: { children: React.ReactNode }) => (
  <div className="grid animate-print">
    <div className="min-h-0 overflow-hidden">{children}</div>
  </div>
);
