import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireApiContext({ requireOrg: true });
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);

    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") ?? "50", 10) || 50));
    const status = searchParams.get("status") ?? undefined;
    const search = searchParams.get("search")?.trim() ?? undefined;

    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = { orgId: auth.org.id };

    if (status && status !== "ALL" && ["PENDING", "PAID", "SHIPPED", "DELIVERED", "CANCELLED"].includes(status)) {
      where.status = status as "PENDING" | "PAID" | "SHIPPED" | "DELIVERED" | "CANCELLED";
    }

    if (search) {
      where.OR = [
        {
          contact: {
            name: { contains: search, mode: "insensitive" },
          },
        },
        {
          contact: {
            waId: { contains: search },
          },
        },
        {
          razorpayPaymentId: { contains: search, mode: "insensitive" },
        },
      ];
    }

    const [orders, totalCount] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          contact: {
            select: { id: true, name: true, waId: true },
          },
          items: {
            include: {
              product: {
                select: { id: true, name: true, imageUrl: true },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);

    const serialized = orders.map((order) => ({
      id: order.id,
      shortId: order.id.slice(0, 8).toUpperCase(),
      status: order.status,
      totalAmount: Number(order.totalAmount),
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: order.razorpayPaymentId,
      customer: {
        id: order.contact.id,
        name: order.contact.name,
        waId: order.contact.waId,
      },
      items: order.items.map((item) => ({
        id: item.id,
        quantity: item.quantity,
        priceAtTime: Number(item.priceAtTime),
        productName: item.product.name,
        productId: item.product.id,
        imageUrl: item.product.imageUrl,
      })),
    }));

    return NextResponse.json({
      success: true,
      data: serialized,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
        hasNextPage: page * limit < totalCount,
        hasPrevPage: page > 1,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error occurred";
    console.error("[API /orders GET] Error:", message);
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  PENDING: ["CANCELLED"],
  PAID: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

export async function PATCH(req: NextRequest) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN", "AGENT"] });
  if (!auth.ok) return auth.response;

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ success: false, message: "Invalid JSON body." }, { status: 400 });
    }

    const { orderId, status } = body as Record<string, unknown>;

    if (!orderId || typeof orderId !== "string") {
      return NextResponse.json({ success: false, message: "orderId is required." }, { status: 400 });
    }

    const validStatuses = ["SHIPPED", "DELIVERED", "CANCELLED"];
    if (!status || typeof status !== "string" || !validStatuses.includes(status)) {
      return NextResponse.json(
        { success: false, message: `status must be one of: ${validStatuses.join(", ")}` },
        { status: 400 },
      );
    }

    const order = await prisma.order.findFirst({
      where: { id: orderId, orgId: auth.org.id },
      select: { id: true, status: true },
    });

    if (!order) {
      return NextResponse.json({ success: false, message: "Order not found." }, { status: 404 });
    }

    const allowed = VALID_TRANSITIONS[order.status] || [];
    if (!allowed.includes(status)) {
      return NextResponse.json(
        {
          success: false,
          message: `Cannot transition from ${order.status} to ${status}. Allowed: ${allowed.length > 0 ? allowed.join(", ") : "none (terminal state)"}`,
        },
        { status: 422 },
      );
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status: status as "SHIPPED" | "DELIVERED" | "CANCELLED" },
    });

    return NextResponse.json({
      success: true,
      message: `Order status updated to ${status}.`,
      data: {
        id: updated.id,
        status: updated.status,
        totalAmount: Number(updated.totalAmount),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update order";
    console.error("[API /orders PATCH] Error:", message);
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
