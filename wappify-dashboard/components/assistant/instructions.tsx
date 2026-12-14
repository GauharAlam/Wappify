"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Clock3, IndianRupee, Package, Plus, type LucideIcon } from "lucide-react";
import { useStore } from "@/components/app/store-context";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { send, useAction } from "@/lib/client";

const MAX = 5000;
const topics = [
  { label: "Delivery", text: "Delivery:\n" },
  { label: "Returns", text: "Returns and exchanges:\n" },
  { label: "Sizes", text: "Sizes and fit:\n" },
  { label: "Discounts", text: "Discounts:\nDon't offer any. If someone asks, say our prices are already fair.\n" },
  { label: "Way of talking", text: "Way of talking:\nFriendly and short. Reply in Hindi if they write in Hindi.\n" },
];

export interface Knows {
  products: number;
  payments: string;
  hours: string;
}

export function Instructions({ initial, knows }: { initial: string; knows: Knows }) {
  const { isManager } = useStore();
  const { pending, run } = useAction();
  const box = useRef<HTMLTextAreaElement>(null);
  const [saved, setSaved] = useState(initial);
  const [text, setText] = useState(initial);
  const changed = text.trim() !== saved.trim();

  const save = async () => {
    if (await run(() => send("PATCH", "/api/settings", { aiContext: text }), "Saved. Try it on the phone")) setSaved(text);
  };
  const addTopic = (topic: string) => {
    const next = `${text.trimEnd()}${text.trim() ? "\n\n" : ""}${topic}`;
    setText(next);
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(next.length, next.length);
      box.current?.scrollTo({ top: box.current.scrollHeight });
    });
  };

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-base font-bold">Tell it about your shop</h2>
        <p className="mt-1 text-soft">Write it the way you&rsquo;d brief someone on their first day. If it isn&rsquo;t here, the assistant won&rsquo;t make it up.</p>
        <Textarea
          ref={box}
          value={text}
          readOnly={!isManager}
          maxLength={MAX}
          onChange={(event) => setText(event.target.value)}
          aria-label="Instructions for the assistant"
          className="mt-3 min-h-72 text-[0.9375rem]"
          placeholder={"Delivery takes 3 to 5 days across India. Free above ₹999, otherwise ₹79.\n\nExchanges within 7 days if unused. No returns on sale items."}
        />
        {isManager && (
          <>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {topics
                .filter((topic) => !text.includes(topic.text.split("\n")[0]))
                .map((topic) => (
                  <button
                    key={topic.label}
                    type="button"
                    onClick={() => addTopic(topic.text)}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-strong px-2.5 py-1 text-xs font-medium text-soft hover:border-solid hover:text-ink"
                  >
                    <Plus className="size-3" aria-hidden /> {topic.label}
                  </button>
                ))}
              <span className="num ml-auto text-xs text-faint">
                {text.length.toLocaleString("en-IN")}/{MAX.toLocaleString("en-IN")}
              </span>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <Button onClick={save} loading={pending} disabled={!changed}>
                Save instructions
              </Button>
              {changed && <span className="text-xs text-soft">Not saved yet</span>}
            </div>
          </>
        )}
      </section>

      <section>
        <h2 className="text-base font-bold">Already knows</h2>
        <p className="mt-1 text-soft">It looks these up as it chats, so there&rsquo;s no need to write them above.</p>
        <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
          <Fact icon={Package} title="Products, prices and stock" value={knows.products ? `${knows.products} on sale` : "None yet"} href="/products" />
          <Fact icon={IndianRupee} title="How customers pay" value={knows.payments} href="/settings/payments" link={isManager} />
          <Fact icon={Clock3} title="When you're open" value={knows.hours} href="/settings/hours" link={isManager} />
        </ul>
      </section>

      <section>
        <h2 className="text-base font-bold">Hands over to a person when</h2>
        <ul className="mt-3 grid gap-x-8 gap-y-2 text-soft sm:grid-cols-2">
          {[
            "a customer asks for one",
            "something went wrong with an order",
            "they send a photo, file or payment screenshot",
            "it isn't sure of the answer",
            "a payment link can't be made",
            "one of your rules says so",
          ].map((reason) => (
            <li key={reason} className="flex items-baseline gap-2.5">
              <span className="size-1.5 shrink-0 -translate-y-0.5 rounded-full bg-rani" aria-hidden /> {reason}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Fact({ icon: Icon, title, value, href, link = true }: { icon: LucideIcon; title: string; value: string; href: string; link?: boolean }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <Icon className="size-4 shrink-0 text-faint" aria-hidden />
      <span className="min-w-0 flex-1 font-medium">{title}</span>
      {link ? (
        <Link href={href} className="text-soft underline-offset-2 hover:text-ink hover:underline">
          {value}
        </Link>
      ) : (
        <span className="text-soft">{value}</span>
      )}
    </li>
  );
}
