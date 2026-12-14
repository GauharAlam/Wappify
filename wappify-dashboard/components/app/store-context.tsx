"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { formatAgo, formatDate, formatDateTime, formatTime } from "@/lib/time";

export interface StoreInfo {
  org: { id: string; name: string; storeCode: string; timezone: string; logoUrl: string | null };
  member: { id: string; role: "OWNER" | "ADMIN" | "AGENT" };
  user: { name: string; email: string; image: string | null; isPlatformAdmin: boolean };
  stores: { id: string; name: string }[];
  isManager: boolean;
  isDemo: boolean;
}

const StoreContext = createContext<StoreInfo | null>(null);

export function StoreProvider({ value, children }: { value: StoreInfo; children: React.ReactNode }) {
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreInfo {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used inside the app layout.");
  return store;
}

const formats = { ago: formatAgo, date: formatDate, time: formatTime, datetime: formatDateTime };

/** A moment, in the store's timezone, with the full date on hover. */
export function Time({ at, as = "ago", className }: { at: string | Date; as?: keyof typeof formats; className?: string }) {
  const { timezone } = useStore().org;
  const [, tick] = useState(0);
  useEffect(() => {
    if (as !== "ago") return;
    const timer = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(timer);
  }, [as]);
  return (
    <time
      dateTime={new Date(at).toISOString()}
      title={formatDateTime(at, timezone)}
      className={className}
      // "5m ago" can tick over between the server render and hydration.
      suppressHydrationWarning
    >
      {formats[as](at, timezone)}
    </time>
  );
}
