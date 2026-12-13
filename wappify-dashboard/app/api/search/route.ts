import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireApiContext({ requireOrg: true });
  if (!auth.ok) return auth.response;

  const q = new URL(req.url).searchParams.get("q")?.trim() || "";
  if (!q) {
    return NextResponse.json({
      success: true,
      data: { conversations: [], contacts: [], products: [], orders: [] },
    });
  }

  try {
    const orgId = auth.org.id;

    const [contacts, products, orders, conversations] = await Promise.all([
      prisma.contact.findMany({
        where: {
          orgId,
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { waId: { contains: q } },
            { email: { contains: q, mode: "insensitive" } },
          ],
        },
        select: { id: true, name: true, waId: true },
        take: 5,
      }),
      prisma.product.findMany({
        where: {
          orgId,
          isActive: true,
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
          ],
        },
        select: { id: true, name: true, price: true, stock: true },
        take: 5,
      }),
      prisma.order.findMany({
        where: {
          orgId,
          OR: [
            { id: { contains: q, mode: "insensitive" } },
            { contact: { name: { contains: q, mode: "insensitive" } } },
            { contact: { waId: { contains: q } } },
          ],
        },
        select: {
          id: true,
          status: true,
          totalAmount: true,
          contact: { select: { name: true, waId: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.conversation.findMany({
        where: {
          orgId,
          OR: [
            { lastMessagePreview: { contains: q, mode: "insensitive" } },
            { contact: { name: { contains: q, mode: "insensitive" } } },
            { contact: { waId: { contains: q } } },
          ],
        },
        select: {
          id: true,
          status: true,
          lastMessagePreview: true,
          contact: { select: { name: true, waId: true } },
        },
        orderBy: { lastMessageAt: { sort: "desc", nulls: "last" } },
        take: 5,
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        contacts,
        products: products.map((p) => ({ ...p, price: Number(p.price) })),
        orders: orders.map((o) => ({
          id: o.id,
          shortId: o.id.slice(0, 8).toUpperCase(),
          status: o.status,
          totalAmount: Number(o.totalAmount),
          customerName: o.contact.name || o.contact.waId,
        })),
        conversations,
      },
    });
  } catch (error) {
    console.error("[API /search GET] Error:", error);
    return NextResponse.json(
      { success: false, message: "Search failed." },
      { status: 500 },
    );
  }
}
