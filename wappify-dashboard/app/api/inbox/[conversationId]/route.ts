import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";
import { REVENUE_STATUSES } from "@/modules/commerce/constants";

export const dynamic = "force-dynamic";

const patchConversationSchema = z.object({
  status: z.enum(["OPEN", "ASSIGNED", "RESOLVED", "CLOSED"]).optional(),
  assignedToId: z.string().nullable().optional(),
  isEscalated: z.boolean().optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  const auth = await requireApiContext({ requireOrg: true });
  if (!auth.ok) return auth.response;

  const { conversationId } = await params;

  try {
    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, orgId: auth.org.id },
      include: {
        contact: true,
        assignedTo: {
          select: {
            id: true,
            email: true,
            role: true,
            user: { select: { name: true, image: true } },
          },
        },
        tags: { include: { tag: true } },
      },
    });

    if (!conversation) {
      return NextResponse.json(
        { success: false, message: "Conversation not found." },
        { status: 404 },
      );
    }

    const [messages, customerOrders, revenueAggregate, orgTags, products, teamMembers] =
      await Promise.all([
        prisma.message.findMany({
          where: { conversationId, orgId: auth.org.id },
          include: {
            senderMember: {
              select: {
                id: true,
                email: true,
                role: true,
                user: { select: { name: true, image: true } },
              },
            },
          },
          orderBy: { createdAt: "asc" },
        }),
        prisma.order.findMany({
          where: { orgId: auth.org.id, contactId: conversation.contactId },
          include: {
            items: {
              include: {
                product: { select: { id: true, name: true } },
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 10,
        }),
        prisma.order.aggregate({
          where: {
            orgId: auth.org.id,
            contactId: conversation.contactId,
            status: { in: [...REVENUE_STATUSES] },
          },
          _sum: { totalAmount: true },
          _count: { _all: true },
        }),
        prisma.tag.findMany({
          where: { orgId: auth.org.id },
          orderBy: { name: "asc" },
        }),
        prisma.product.findMany({
          where: { orgId: auth.org.id, isActive: true },
          select: { id: true, name: true, price: true, stock: true, imageUrl: true },
          orderBy: { createdAt: "desc" },
          take: 50,
        }),
        prisma.orgMember.findMany({
          where: { orgId: auth.org.id, isActive: true },
          select: {
            id: true,
            email: true,
            role: true,
            user: { select: { name: true, image: true } },
          },
          orderBy: { createdAt: "asc" },
        }),
      ]);

    if (conversation.unreadCount > 0) {
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { unreadCount: 0 },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        conversation,
        messages,
        customerStats: {
          ltv: Number(revenueAggregate._sum.totalAmount || 0),
          paidOrderCount: revenueAggregate._count._all,
        },
        orders: customerOrders.map((o) => ({
          id: o.id,
          status: o.status,
          totalAmount: Number(o.totalAmount),
          razorpayOrderId: o.razorpayOrderId,
          createdAt: o.createdAt,
          items: o.items.map((item) => ({
            id: item.id,
            quantity: item.quantity,
            priceAtTime: Number(item.priceAtTime),
            productName: item.product.name,
          })),
        })),
        orgTags,
        availableProducts: products.map((p) => ({
          ...p,
          price: Number(p.price),
        })),
        teamMembers,
      },
    });
  } catch (error) {
    console.error("[API /inbox/[id] GET] Error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to fetch conversation." },
      { status: 500 },
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN", "AGENT"] });
  if (!auth.ok) return auth.response;

  const { conversationId } = await params;

  try {
    const raw = await req.json().catch(() => null);
    const parsed = patchConversationSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: parsed.error.issues[0]?.message || "Invalid update payload." },
        { status: 400 },
      );
    }

    const { status, assignedToId, isEscalated } = parsed.data;

    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, orgId: auth.org.id },
    });

    if (!conversation) {
      return NextResponse.json(
        { success: false, message: "Conversation not found." },
        { status: 404 },
      );
    }

    const updateData: Prisma.ConversationUncheckedUpdateInput = {};

    if (status !== undefined) {
      updateData.status = status;
    }

    if (isEscalated !== undefined) {
      updateData.isEscalated = isEscalated;
    }

    if (assignedToId !== undefined) {
      if (assignedToId === null || assignedToId === "") {
        updateData.assignedToId = null;
        if (!updateData.status && conversation.status === "ASSIGNED") {
          updateData.status = "OPEN";
        }
      } else {
        const assignee = await prisma.orgMember.findFirst({
          where: { id: assignedToId, orgId: auth.org.id, isActive: true },
        });

        if (!assignee) {
          return NextResponse.json(
            { success: false, message: "Assignee not found in this organization." },
            { status: 400 },
          );
        }

        updateData.assignedToId = assignedToId;
        if (!updateData.status) {
          updateData.status = "ASSIGNED";
        }
      }
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { success: false, message: "No valid fields to update." },
        { status: 400 },
      );
    }

    const updated = await prisma.conversation.update({
      where: { id: conversationId },
      data: updateData,
      include: {
        contact: true,
        assignedTo: {
          select: {
            id: true,
            email: true,
            role: true,
            user: { select: { name: true, image: true } },
          },
        },
        tags: { include: { tag: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        orgId: auth.org.id,
        userId: auth.appUser.id,
        action: "UPDATE_CONVERSATION",
        entity: "Conversation",
        entityId: conversationId,
        metadata: updateData as Prisma.InputJsonValue,
      },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("[API /inbox/[id] PATCH] Error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to update conversation." },
      { status: 500 },
    );
  }
}
