import type { Metadata } from "next";
import { Page } from "@/components/app/page";
import { StoreLink } from "@/components/app/store-link";
import { Queue } from "@/components/home/queue";
import { Setup } from "@/components/home/setup";
import { Week } from "@/components/home/week";
import { Card } from "@/components/ui/display";
import { isManager, requireStore } from "@/lib/auth";
import { getAnalytics } from "@/lib/queries/analytics";
import { listThreads } from "@/lib/queries/inbox";
import { listOrders } from "@/lib/queries/orders";
import { getSetup, orgStoreLink } from "@/lib/queries/store";
import { dayKey, formatDayKey, greeting } from "@/lib/time";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage() {
  const { org, member, user } = await requireStore();
  const [waiting, toConfirm, toShip, week, setup] = await Promise.all([
    listThreads(org.id, { view: "needs-person", memberId: member.id }),
    listOrders(org.id, { view: "to-confirm" }),
    listOrders(org.id, { view: "to-ship" }),
    getAnalytics(org.id, org.timezone, 7),
    isManager(member.role) ? getSetup(org) : [],
  ]);
  const link = orgStoreLink(org);
  const first = user.name?.split(" ")[0];

  return (
    <Page>
      <header className="pb-6">
        <p className="text-soft">{formatDayKey(dayKey(Date.now(), org.timezone))}</p>
        <h1 className="display mt-1.5 text-[2rem]">
          {greeting(org.timezone)}
          {first && `, ${first}`}
        </h1>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-4">
          <Queue initial={{ waiting, toConfirm, toShip }} />
          {setup.length > 0 && <Setup steps={setup} />}
        </div>
        <div className="space-y-4">
          <Week week={week} />
          {link && (
            <Card className="p-5">
              <h2 className="mb-3 font-bold">Your WhatsApp link</h2>
              <StoreLink link={link} storeCode={org.storeCode} />
            </Card>
          )}
        </div>
      </div>
    </Page>
  );
}
