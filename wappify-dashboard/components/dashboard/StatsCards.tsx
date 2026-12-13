import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { IndianRupee, ShoppingCart, Clock, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { getRequiredOrgId } from "@/lib/auth-utils";
import { REVENUE_STATUSES, formatINR } from "@/modules/commerce/constants";

async function getDashboardStats() {
  const orgId = await getRequiredOrgId();

  if (!orgId) {
    return {
      totalOrders: 0,
      totalRevenue: 0,
      paidOrdersCount: 0,
      pendingOrders: 0,
      totalCustomers: 0,
    };
  }

  const [allOrders, paidOrders, pendingCount, totalCustomers] =
    await Promise.all([
      prisma.order.count({ where: { orgId } }),
      prisma.order.findMany({
        where: { orgId, status: { in: [...REVENUE_STATUSES] } },
        select: { totalAmount: true },
      }),
      prisma.order.count({ where: { orgId, status: "PENDING" } }),
      prisma.contact.count({ where: { orgId } }),
    ]);

  const totalRevenue = paidOrders.reduce(
    (sum: number, order: { totalAmount: unknown }) => sum + Number(order.totalAmount),
    0,
  );

  return {
    totalOrders: allOrders,
    totalRevenue,
    paidOrdersCount: paidOrders.length,
    pendingOrders: pendingCount,
    totalCustomers,
  };
}

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle: string;
  icon: React.ElementType;
  iconClassName: string;
  bgClassName: string;
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  iconClassName,
  bgClassName,
}: StatCardProps) {
  return (
    <Card className="relative overflow-hidden rounded-xl shadow-xs transition-shadow hover:shadow-md">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </CardTitle>
        <div className={cn("rounded-lg p-2", bgClassName)}>
          <Icon className={cn("h-4 w-4", iconClassName)} />
        </div>
      </CardHeader>

      <CardContent>
        <div className="font-mono text-2xl font-bold tracking-tight text-foreground">
          {value}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
      </CardContent>
    </Card>
  );
}

export default async function StatsCards() {
  const stats = await getDashboardStats();

  const cards: StatCardProps[] = [
    {
      title: "Total Revenue",
      value: formatINR(stats.totalRevenue),
      subtitle: `From ${stats.paidOrdersCount} paid orders`,
      icon: IndianRupee,
      iconClassName: "text-emerald-600 dark:text-emerald-400",
      bgClassName: "bg-emerald-500/10",
    },
    {
      title: "Total Orders",
      value: stats.totalOrders.toLocaleString("en-IN"),
      subtitle: "All-time WhatsApp orders",
      icon: ShoppingCart,
      iconClassName: "text-indigo-600 dark:text-indigo-400",
      bgClassName: "bg-indigo-500/10",
    },
    {
      title: "Pending Checkout",
      value: stats.pendingOrders.toLocaleString("en-IN"),
      subtitle: "Awaiting payment completion",
      icon: Clock,
      iconClassName: "text-amber-600 dark:text-amber-400",
      bgClassName: "bg-amber-500/10",
    },
    {
      title: "Customers",
      value: stats.totalCustomers.toLocaleString("en-IN"),
      subtitle: "Unique WhatsApp contacts",
      icon: Users,
      iconClassName: "text-sky-600 dark:text-sky-400",
      bgClassName: "bg-sky-500/10",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <StatCard key={card.title} {...card} />
      ))}
    </div>
  );
}
