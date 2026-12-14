"use client";

import { useCallback, useState } from "react";
import { MessagesSquare } from "lucide-react";
import { useLive, usePulse } from "@/components/app/pulse";
import { Button } from "@/components/ui/button";
import { EmptyState, ViewTabs } from "@/components/ui/display";
import { SearchInput } from "@/components/ui/form";
import { Dialog, SheetContent } from "@/components/ui/overlay";
import { useAddress } from "@/lib/client";
import type { InboxView, Thread, ThreadSummary } from "@/lib/queries/inbox";
import { cn, plural } from "@/lib/utils";
import { CustomerPanel } from "./customer-panel";
import { ThreadList } from "./thread-list";
import { ThreadView } from "./thread-view";

interface ThreadPage {
  threads: ThreadSummary[];
  hasMore: boolean;
}

const PAGE = 40;

export function Inbox({ initial }: { initial: { view: InboxView; list: ThreadPage; thread: Thread | null } }) {
  const pulse = usePulse();
  const address = useAddress();
  const view = (address.get("view") as InboxView | null) ?? "open";
  const chat = address.get("chat");
  const [search, setSearch] = useState("");
  const [take, setTake] = useState(PAGE);
  const [details, setDetails] = useState(false);

  const key = (name: string, text = "", size = PAGE) =>
    `/api/inbox?${new URLSearchParams({ view: name, ...(text ? { search: text } : {}), ...(size > PAGE ? { take: String(size) } : {}) })}`;
  const { data, mutate } = useLive<ThreadPage>(key(view, search, take), { key: key(initial.view), data: initial.list });
  const refresh = useCallback(() => void mutate(), [mutate]);

  const contactId = data?.threads.find((t) => t.id === chat)?.contactId ?? (initial.thread?.id === chat ? initial.thread?.contactId : undefined);
  const longest = data?.threads.filter((t) => t.waitingSince).sort((a, b) => a.waitingSince!.localeCompare(b.waitingSince!))[0];

  return (
    <div className="flex h-full">
      <section aria-label="Chats" className={cn("w-full flex-col border-line md:flex md:w-80 md:shrink-0 md:border-r xl:w-[21.5rem]", chat ? "hidden" : "flex")}>
        <div className="space-y-3 px-4 pb-2 pt-5">
          <h1 className="display text-2xl">Inbox</h1>
          <SearchInput placeholder="Name or number" onSearch={setSearch} />
          <ViewTabs
            label="Which chats to show"
            className="-mx-1"
            value={view}
            onChange={(next) => {
              setTake(PAGE);
              address.set({ view: next === "open" ? null : next });
            }}
            views={[
              { value: "open", label: "Open" },
              { value: "needs-person", label: "Waiting", count: pulse.needsPerson, tone: "rani" },
              { value: "mine", label: "Mine" },
              { value: "resolved", label: "Done" },
            ]}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <ThreadList
            threads={data?.threads}
            view={view}
            search={search}
            selected={chat}
            hasMore={data?.hasMore ?? false}
            onSelect={(id) => address.set({ chat: id })}
            onMore={() => setTake(take + PAGE)}
          />
        </div>
      </section>

      <section aria-label="Conversation" className={cn("min-w-0 flex-1 flex-col md:flex", chat ? "flex" : "hidden")}>
        {chat ? (
          <ThreadView
            key={chat}
            id={chat}
            initial={initial.thread?.id === chat ? initial.thread : null}
            onBack={() => address.set({ chat: null })}
            onDetails={() => setDetails(true)}
            onChanged={refresh}
          />
        ) : (
          <EmptyState
            icon={MessagesSquare}
            className="m-auto"
            title={pulse.needsPerson ? `${plural(pulse.needsPerson, "customer is", "customers are")} waiting for a person` : "You're all caught up"}
            action={longest && <Button variant="rani" onClick={() => address.set({ chat: longest.id })}>Open {longest.name.split(" ")[0]}&rsquo;s chat</Button>}
          >
            {pulse.needsPerson ? "Start with whoever has waited longest." : "The assistant is answering. Pick any chat to read along or step in."}
          </EmptyState>
        )}
      </section>

      {chat && contactId && (
        <>
          <aside aria-label="Customer details" className="hidden w-[19rem] shrink-0 overflow-y-auto border-l border-line p-5 xl:block">
            <CustomerPanel key={contactId} contactId={contactId} onChanged={refresh} />
          </aside>
          <Dialog open={details} onOpenChange={setDetails}>
            <SheetContent title="Customer">
              <CustomerPanel key={contactId} contactId={contactId} onChanged={refresh} />
            </SheetContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
