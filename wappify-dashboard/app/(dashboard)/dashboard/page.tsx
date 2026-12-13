import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, MessageSquare, Plus, Settings2, Store } from "lucide-react";
import { ModuleLauncher } from "@/components/home/ModuleLauncher";
import StatsCards from "@/components/dashboard/StatsCards";
import RecentOrdersTable from "@/components/dashboard/RecentOrdersTable";
import { Card, CardContent } from "@/components/ui/card";
import { getRequiredDashboardContext } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { getStoreLink } from "@/lib/whatsapp";
import { REVENUE_STATUSES } from "@/modules/commerce/constants";
import type { ModuleDefinition } from "@/modules/platform/module-config";

export const metadata = {
  title: "Home",
};

export default async function DashboardPage() {
  const { org, appUser } = await getRequiredDashboardContext();
  const [
    productCount,
    orderCount,
    contactCount,
    openConversations,
    activeRules,
    paidOrders,
    escalatedCount,
  ] = await Promise.all([
    prisma.product.count({ where: { orgId: org.id } }),
    prisma.order.count({ where: { orgId: org.id } }),
    prisma.contact.count({ where: { orgId: org.id } }),
    prisma.conversation.count({
      where: { orgId: org.id, status: { in: ["OPEN", "ASSIGNED"] } },
    }),
    prisma.automationRule.count({ where: { orgId: org.id, isActive: true } }),
    prisma.order.count({
      where: { orgId: org.id, status: { in: [...REVENUE_STATUSES] } },
    }),
    prisma.conversation.count({
      where: { orgId: org.id, isEscalated: true, status: { in: ["OPEN", "ASSIGNED"] } },
    }),
  ]);

  const stats: Array<{
    key: ModuleDefinition["key"];
    value: string;
    detail: string;
    isLive?: boolean;
  }> = [
    {
      key: "marketing",
      value: `${contactCount}`,
      detail: "reachable campaign audience",
      isLive: true,
    },
    {
      key: "commerce",
      value: `${orderCount}`,
      detail: `${productCount} products in catalog`,
      isLive: true,
    },
    {
      key: "support",
      value: `${openConversations}`,
      detail:
        escalatedCount > 0
          ? `${escalatedCount} escalated awaiting reply`
          : "open conversations",
      isLive: true,
    },
    {
      key: "crm",
      value: `${contactCount}`,
      detail: "customer profiles",
      isLive: true,
    },
    {
      key: "automation",
      value: `${activeRules}`,
      detail: "active WhatsApp rules",
      isLive: true,
    },
    {
      key: "analytics",
      value: `${paidOrders}`,
      detail: "paid & fulfilled orders",
      isLive: true,
    },
  ];

  const firstName = appUser.name?.split(" ")[0] || "there";
  const waHostNumber =
    org.whatsappNumber ||
    process.env.PLATFORM_WHATSAPP_NUMBER ||
    process.env.NEXT_PUBLIC_PLATFORM_WHATSAPP_NUMBER ||
    "";
  const storeLink =
    waHostNumber && org.storeCode ? getStoreLink(waHostNumber, org.storeCode) : null;

  return (
    <div className="mx-auto max-w-7xl space-y-8 pb-8">
      {/* Header */}
      <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            {org.name} workspace
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground">
            Welcome back, {firstName}.
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            Monitor live WhatsApp revenue, respond in the 3-column Live Inbox, and keep your AI commerce catalog in sync.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/inbox"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
          >
            <MessageSquare className="h-4 w-4" />
            Open Live Inbox
          </Link>
          <Link
            href="/products"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border bg-card px-4 text-sm font-semibold text-foreground shadow-xs transition-colors hover:bg-muted"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </Link>
        </div>
      </section>

      {/* Storefront / Setup Banner */}
      <section>
        <Card className="rounded-2xl border bg-card shadow-xs">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Store className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-display text-sm font-semibold text-foreground">
                    WhatsApp Storefront Ready
                  </p>
                  {org.storeCode && (
                    <span className="rounded-full border bg-muted px-2 py-0.5 font-mono text-[11px] font-medium text-foreground">
                      STORE-{org.storeCode}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {storeLink
                    ? "Share your store trigger link on Instagram, packaging, or QR codes to open AI-guided shopping."
                    : "Configure your WhatsApp number and payment mode in Settings to unlock live checkouts."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {storeLink && (
                <a
                  href={storeLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
                >
                  Launch Store Chat
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              )}
              <Link
                href="/settings"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border bg-background px-3.5 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <Settings2 className="h-3.5 w-3.5" />
                Settings
              </Link>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* KPI Metrics */}
      <section>
        <Suspense
          fallback={
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-28 animate-pulse rounded-xl border bg-card" />
              ))}
            </div>
          }
        >
          <StatsCards />
        </Suspense>
      </section>

      {/* Workspaces Launcher */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-foreground">
              Workspaces
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Jump directly into commerce, customer relationships, campaigns, and automation.
            </p>
          </div>
          <span className="hidden rounded-full border bg-card px-3 py-1 font-mono text-[11px] text-muted-foreground sm:block">
            6 live modules
          </span>
        </div>
        <ModuleLauncher stats={stats} />
      </section>

      {/* Recent Orders */}
      <section>
        <Suspense
          fallback={
            <div className="h-64 animate-pulse rounded-2xl border bg-card" />
          }
        >
          <RecentOrdersTable />
        </Suspense>
      </section>
    </div>
  );
}
