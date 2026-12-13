import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

const REVENUE_STATUSES = ["PAID", "SHIPPED", "DELIVERED"] as const;

export async function GET() {
  const auth = await requireApiContext({ requireOrg: true });
  if (!auth.ok) return auth.response;

  const orgId = auth.org.id;

  try {
    const [totalOrders, paidOrders, pendingOrders, totalCustomers] =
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
      (sum, order) => sum + Number(order.totalAmount),
      0,
    );

    return NextResponse.json({
      totalOrders,
      totalRevenue,
      paidOrdersCount: paidOrders.length,
      pendingOrders,
      totalCustomers,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Internal server error";
    console.error("[API /stats] Error:", message);
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
