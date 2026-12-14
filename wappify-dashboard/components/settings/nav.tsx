"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const sections = [
  { href: "/settings", label: "General" },
  { href: "/settings/whatsapp", label: "WhatsApp" },
  { href: "/settings/payments", label: "Payments" },
  { href: "/settings/hours", label: "Opening hours" },
  { href: "/settings/team", label: "Team" },
  { href: "/settings/billing", label: "Plan" },
];

export function SettingsNav() {
  const pathname = usePathname();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    // On a phone the row scrolls sideways, and the last ones start out of sight.
    const current = nav.current?.querySelector<HTMLElement>("[aria-current]");
    if (current) nav.current!.scrollLeft = current.offsetLeft - (nav.current!.clientWidth - current.offsetWidth) / 2;
  }, [pathname]);
  return (
    <nav ref={nav} aria-label="Settings" className="relative flex gap-1 overflow-x-auto [scrollbar-width:none] max-md:-mx-4 max-md:px-4 md:w-40 md:shrink-0 md:flex-col">
      {sections.map((section) => {
        const current = pathname === section.href;
        return (
          <Link
            key={section.href}
            href={section.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-lg px-3 py-2 font-medium transition-colors",
              current ? "bg-sunken font-semibold text-ink" : "text-soft hover:text-ink",
            )}
          >
            {section.label}
          </Link>
        );
      })}
    </nav>
  );
}
