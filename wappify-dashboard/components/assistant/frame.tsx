"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { TestPhone } from "./test-phone";

const tabs = [
  { href: "/assistant", label: "Instructions" },
  { href: "/assistant/rules", label: "Rules" },
];

/** Change something on the left, try it on the right. The phone keeps its place between tabs. */
export function AssistantFrame({ samples, offline, children }: { samples: string[]; offline: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  const [trying, setTrying] = useState(false);
  const pill = "inline-flex h-8 items-center rounded-full px-3.5 text-[0.8125rem] font-semibold transition-colors";
  const on = "bg-ink text-surface";
  const off = "text-soft hover:bg-sunken hover:text-ink";

  return (
    <div className="flex h-full">
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-8">
          <h1 className="display text-[1.75rem]">Assistant</h1>
          <p className="mt-1.5 text-soft">What it knows, when it steps aside, and how it sounds to a customer.</p>
          <nav aria-label="Assistant" className="mb-6 mt-5 flex gap-1">
            {tabs.map((tab) => {
              const current = pathname === tab.href && !trying;
              return (
                <Link key={tab.href} href={tab.href} onClick={() => setTrying(false)} aria-current={current ? "page" : undefined} className={cn(pill, current ? on : off)}>
                  {tab.label}
                </Link>
              );
            })}
            <button type="button" onClick={() => setTrying(true)} aria-pressed={trying} className={cn(pill, "xl:hidden", trying ? on : off)}>
              Try it
            </button>
          </nav>
          <div className={cn(trying && "max-xl:hidden")}>{children}</div>
          {trying && <TestPhone samples={samples} offline={offline} className="mx-auto max-w-sm xl:hidden" />}
        </div>
      </div>
      <aside aria-label="Test chat" className="hidden w-[23.5rem] shrink-0 overflow-y-auto border-l border-line bg-canvas/50 p-6 xl:block">
        <TestPhone samples={samples} offline={offline} />
      </aside>
    </div>
  );
}
