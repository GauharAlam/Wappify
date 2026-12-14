import type { Metadata } from "next";
import { Inbox } from "@/components/inbox/inbox";
import { requireStore } from "@/lib/auth";
import { getThread, listThreads, type InboxView } from "@/lib/queries/inbox";
import { one } from "@/lib/utils";

export const metadata: Metadata = { title: "Inbox" };

const views: InboxView[] = ["open", "needs-person", "mine", "resolved"];

export default async function InboxPage({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const { org, member } = await requireStore();
  const query = await searchParams;
  const chat = one(query.chat);
  const view = views.find((v) => v === one(query.view)) ?? "open";
  const [list, thread] = await Promise.all([
    listThreads(org.id, { view, memberId: member.id }),
    // A chat that no longer exists shows its own message in the pane.
    chat ? getThread(org.id, { id: chat }).catch(() => null) : null,
  ]);
  return <Inbox initial={{ view, list, thread }} />;
}
