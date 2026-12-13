import { prisma } from "@/lib/prisma";
import type { Metadata } from "next";
import { getRequiredOrg } from "@/lib/auth-utils";
import { TrendingUp, Users, ShoppingBag, IndianRupee } from "lucide-react";
import AnalyticsCharts from "@/components/dashboard/AnalyticsCharts";
import { format, subDays } from "date-fns";
import { cn } from "@/lib/utils";
import { REVENUE_STATUSES, formatINR } from "@/modules/commerce/constants";

export const metadata: Metadata = {
  title: "Analytics",
};

export default async function AnalyticsPage() {
  const org = await getRequiredOrg();

  const [orders, totalCustomers] = await Promise.all([
    prisma.order.findMany({
      where: { orgId: org.id, status: { in: [...REVENUE_STATUSES] } },
      include: { items: { include: { product: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.contact.count({
      where: { orgId: org.id },
    }),
  ]);

  const totalRevenue = orders.reduce((sum, o) => sum + Number(o.totalAmount), 0);
  const totalOrders = orders.length;
  const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
  const conversionRate = totalCustomers > 0 ? (totalOrders / totalCustomers) * 100 : 0;

  const last30Days = Array.from({ length: 30 }).map((_, i) => {
    const date = subDays(new Date(), 29 - i);
    const dateStr = format(date, "MMM dd");
    const dayKey = format(date, "yyyy-MM-dd");
    const dayOrders = orders.filter((o) => format(o.createdAt, "yyyy-MM-dd") === dayKey);
    const revenue = dayOrders.reduce((sum, o) => sum + Number(o.totalAmount), 0);
    return { name: dateStr, revenue };
  });

  const productSales: Record<string, { name: string; sales: number }> = {};
  orders.forEach((o) => {
    o.items.forEach((item) => {
      const pid = item.productId;
      if (!productSales[pid]) {
        productSales[pid] = { name: item.product.name, sales: 0 };
      }
      productSales[pid].sales += item.quantity;
    });
  });

  const topProducts = Object.values(productSales)
    .sort((a, b) => b.sales - a.sales)
    .slice(0, 5);

  const kpis = [
    {
      label: "Settled Revenue",
      val: formatINR(totalRevenue),
      icon: IndianRupee,
      color: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-500/10",
    },
    {
      label: "Paid Orders",
      val: totalOrders.toLocaleString("en-IN"),
      icon: ShoppingBag,
      color: "text-indigo-600 dark:text-indigo-400",
      bg: "bg-indigo-500/10",
    },
    {
      label: "Avg. Order Value",
      val: formatINR(Math.round(avgOrderValue)),
      icon: TrendingUp,
      color: "text-violet-600 dark:text-violet-400",
      bg: "bg-violet-500/10",
    },
    {
      label: "Conversion Rate",
      val: `${conversionRate.toFixed(1)}%`,
      icon: Users,
      color: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-500/10",
    },
  ];

  return (
    <div className="space-y-8 pb-10">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Revenue & Commerce Analytics
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tracking settled orders (PAID, SHIPPED, DELIVERED) and product velocity across WhatsApp.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="rounded-xl border bg-card p-5 shadow-xs">
              <div className="flex items-center gap-4">
                <div className={cn("rounded-lg p-2.5", kpi.bg)}>
                  <Icon className={cn("h-5 w-5", kpi.color)} />
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {kpi.label}
                  </p>
                  <h3 className="mt-1 font-mono text-2xl font-bold tracking-tight text-foreground">
                    {kpi.val}
                  </h3>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <AnalyticsCharts lineData={last30Days} barData={topProducts} />
    </div>
  );
}
