import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { startOfDay, subDays } from "date-fns";
import { requireApiContext } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

const REVENUE_STATUSES = ["PAID", "SHIPPED", "DELIVERED"] as const;

export async function GET() {
  const auth = await requireApiContext({ requireOrg: true });
  if (!auth.ok) return auth.response;

  const orgId = auth.org.id;

  try {
    const thirtyDaysAgo = startOfDay(subDays(new Date(), 29));

    const ordersInPeriod = await prisma.order.findMany({
      where: {
        orgId,
        createdAt: { gte: thirtyDaysAgo },
      },
      select: {
        createdAt: true,
        totalAmount: true,
        status: true,
      },
      orderBy: { createdAt: "asc" },
    });

    const dailyStats: Record<string, { revenue: number; orders: number }> = {};
    for (let i = 0; i < 30; i++) {
      const dateStr = startOfDay(subDays(new Date(), i)).toISOString().split("T")[0];
      dailyStats[dateStr] = { revenue: 0, orders: 0 };
    }

    ordersInPeriod.forEach((order) => {
      const dateStr = order.createdAt.toISOString().split("T")[0];
      if (dailyStats[dateStr]) {
        if (order.status === "PAID" || order.status === "SHIPPED" || order.status === "DELIVERED") {
          dailyStats[dateStr].revenue += Number(order.totalAmount);
        }
        dailyStats[dateStr].orders += 1;
      }
    });

    const chartData = Object.entries(dailyStats)
      .map(([date, data]) => ({ date, ...data }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const statusCounts = await prisma.order.groupBy({
      by: ["status"],
      where: { orgId },
      _count: { id: true },
    });

    const orderDistribution = statusCounts.map((s) => ({
      status: s.status,
      count: s._count.id,
    }));

    const paidOrderItems = await prisma.orderItem.findMany({
      where: {
        order: {
          orgId,
          status: { in: [...REVENUE_STATUSES] },
        },
      },
      select: {
        productId: true,
        quantity: true,
        priceAtTime: true,
        product: { select: { name: true } },
      },
    });

    const productTotals = new Map<string, { name: string; quantity: number; revenue: number }>();
    for (const item of paidOrderItems) {
      const current = productTotals.get(item.productId) ?? {
        name: item.product.name,
        quantity: 0,
        revenue: 0,
      };
      current.quantity += item.quantity;
      current.revenue += item.quantity * Number(item.priceAtTime);
      productTotals.set(item.productId, current);
    }

    const topProducts = Array.from(productTotals.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    const [totalRevenueResult, totalCustomers, paidOrdersCount] = await Promise.all([
      prisma.order.aggregate({
        where: {
          orgId,
          status: { in: [...REVENUE_STATUSES] },
        },
        _sum: { totalAmount: true },
      }),
      prisma.contact.count({
        where: { orgId },
      }),
      prisma.order.count({
        where: {
          orgId,
          status: { in: [...REVENUE_STATUSES] },
        },
      }),
    ]);

    const totalRevenue = Number(totalRevenueResult._sum.totalAmount || 0);

    return NextResponse.json({
      success: true,
      summary: {
        totalRevenue,
        totalCustomers,
        paidOrdersCount,
        aov: paidOrdersCount > 0 ? totalRevenue / paidOrdersCount : 0,
      },
      chartData,
      orderDistribution,
      topProducts,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch analytics";
    console.error("[API /analytics] Error:", message);
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
