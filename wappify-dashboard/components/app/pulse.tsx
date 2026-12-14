"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import useSWR, { SWRConfig, useSWRConfig } from "swr";
import { fetcher } from "@/lib/client";
import type { Pulse } from "@/lib/queries/pulse";

const PulseContext = createContext<Pulse | null>(null);

/** What's waiting right now, kept current in every open tab. */
export function usePulse(): Pulse {
  const pulse = useContext(PulseContext);
  if (!pulse) throw new Error("usePulse must be used inside the app layout.");
  return pulse;
}

/** `useSWR` that starts from what the server already rendered. */
export function useLive<T>(key: string | null, initial?: { key: string; data: T }) {
  return useSWR<T, Error>(key, { fallbackData: initial && initial.key === key ? initial.data : undefined });
}

export function PulseProvider({ initial, children }: { initial: Pulse; children: React.ReactNode }) {
  return (
    <SWRConfig value={{ fetcher, keepPreviousData: true, errorRetryInterval: 5_000 }}>
      <Beat initial={initial}>{children}</Beat>
    </SWRConfig>
  );
}

const canNotify = () => "Notification" in window && Notification.permission === "granted";

/** A background tab only keeps checking if it can tell someone. SWR also asks this on the server. */
const asleep = () => typeof document !== "undefined" && document.hidden && !canNotify();

function Beat({ initial, children }: { initial: Pulse; children: React.ReactNode }) {
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const { data: pulse = initial } = useSWR<Pulse>("/api/pulse", {
    fallbackData: initial,
    refreshInterval: () => (document.hidden ? 15_000 : 3_000),
    refreshWhenHidden: true,
    isPaused: asleep,
  });

  const previous = useRef(initial);
  useEffect(() => {
    const before = previous.current;
    previous.current = pulse;
    const refresh = (...paths: string[]) =>
      mutate((key) => typeof key === "string" && paths.some((path) => key.startsWith(path)));
    if (pulse.inboxVersion !== before.inboxVersion) void refresh("/api/inbox");
    if (pulse.ordersVersion !== before.ordersVersion) void refresh("/api/orders", "/api/contacts");

    if (pulse.needsPerson > before.needsPerson && document.hidden && canNotify()) {
      const alert = new Notification("A customer needs a person", { body: "Open the inbox to reply.", tag: "needs-person" });
      alert.onclick = () => {
        window.focus();
        router.push("/inbox?view=needs-person");
      };
    }
  }, [pulse, mutate, router]);

  useTitleCount(pulse.needsPerson);
  return <PulseContext.Provider value={pulse}>{children}</PulseContext.Provider>;
}

/** Puts "(2)" in the browser tab while chats are waiting for a person. */
function useTitleCount(count: number) {
  useEffect(() => {
    const apply = () => {
      const base = document.title.replace(/^\(\d+\) /, "");
      const wanted = count > 0 ? `(${count}) ${base}` : base;
      if (document.title !== wanted) document.title = wanted;
    };
    apply();
    // Next replaces the title after every navigation.
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [count]);
}
