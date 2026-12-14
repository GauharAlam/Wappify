"use client";

import { useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

const screens = [
  {
    id: "inbox",
    label: "Inbox",
    text: "Chats that need a person are pink and come with the reason. Take one over, send a bill, hand it back.",
    alt: "The inbox, with a chat waiting for a person because the wrong colour was delivered",
  },
  {
    id: "orders",
    label: "Orders",
    text: "Every bill in one list: payments to check, parcels to ship, and who hasn't paid yet.",
    alt: "The orders list, with one payment to check and two orders ready to ship",
  },
  {
    id: "campaigns",
    label: "Campaigns",
    text: "Before anything goes out, see exactly how many people will get it and why the rest won't.",
    alt: "A campaign being written, showing 3 customers will get it and 85 won't because of WhatsApp's 24-hour rule",
  },
  {
    id: "assistant",
    label: "Assistant",
    text: "Brief it in plain words, add rules for what you won't leave to judgement, and try it as a customer on the side.",
    alt: "The assistant's rules next to a test chat on a phone",
  },
  {
    id: "analytics",
    label: "Analytics",
    text: "What you sold, what sold best, when people write, and how much of the talking the assistant did.",
    alt: "Charts of daily sales, replies by the assistant and by people, and busy hours",
  },
];

export function Showcase() {
  const [open, setOpen] = useState(0);
  const pick = (index: number, focus?: boolean) => {
    const next = (index + screens.length) % screens.length;
    setOpen(next);
    if (focus) document.getElementById(`tab-${screens[next].id}`)?.focus();
  };
  return (
    <section id="product" className="scroll-mt-8 bg-canvas py-24 lg:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <h2 className="display max-w-3xl text-[clamp(2.5rem,6vw,4.25rem)] leading-[0.95]">Your whole shop, behind one chat</h2>
        <div role="tablist" aria-label="Screens" className="-mx-5 mt-10 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {screens.map((screen, index) => (
            <button
              key={screen.id}
              id={`tab-${screen.id}`}
              type="button"
              role="tab"
              aria-selected={index === open}
              aria-controls="screen"
              tabIndex={index === open ? 0 : -1}
              onClick={() => pick(index)}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight") pick(index + 1, true);
                if (event.key === "ArrowLeft") pick(index - 1, true);
              }}
              className={cn(
                "h-11 shrink-0 rounded-full px-5 text-base font-semibold transition-colors",
                index === open ? "bg-forest text-white" : "text-soft hover:bg-sunken hover:text-ink",
              )}
            >
              {screen.label}
            </button>
          ))}
        </div>
        <div id="screen" role="tabpanel" aria-labelledby={`tab-${screens[open].id}`} className="mt-6">
          {/* All five stay stacked in one cell, so switching never moves the page. */}
          <div className="grid">
            {screens.map((screen, index) => (
              <p key={screen.id} aria-hidden={index !== open} className={cn("col-start-1 row-start-1 max-w-2xl text-lg leading-relaxed text-soft", index !== open && "invisible")}>
                {screen.text}
              </p>
            ))}
          </div>
          <div className="-mr-5 mt-8 overflow-x-auto rounded-l-2xl border border-r-0 border-line-strong shadow-pop sm:mr-0 sm:rounded-2xl sm:border-r">
            <Image
              key={screens[open].id}
              src={`/product/${screens[open].id}.webp`}
              alt={screens[open].alt}
              width={2040}
              height={1275}
              sizes="(min-width: 1280px) 1216px, (min-width: 640px) 95vw, 820px"
              className="w-full min-w-[820px] animate-in fade-in-0 duration-300 sm:min-w-0"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
