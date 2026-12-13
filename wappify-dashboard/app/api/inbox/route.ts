import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";
import { sendWhatsAppMessage } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireApiContext({ requireOrg: true });
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const escalatedOnly = searchParams.get("escalated") === "true";
  const assignedToMe = searchParams.get("mine") === "true";
  const search = searchParams.get("search")?.trim();
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));

  try {
    const where: Prisma.ConversationWhereInput = { orgId: auth.org.id };

    if (status && ["OPEN", "ASSIGNED", "RESOLVED", "CLOSED"].includes(status)) {
      where.status = status as "OPEN" | "ASSIGNED" | "RESOLVED" | "CLOSED";
    }

    if (escalatedOnly) {
      where.isEscalated = true;
    }

    if (assignedToMe) {
      where.assignedToId = auth.membership.id;
    }

    if (search) {
      where.contact = {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { waId: { contains: search } },
        ],
      };
    }

    const [conversations, total] = await Promise.all([
      prisma.conversation.findMany({
        where,
        include: {
          contact: {
            select: { id: true, name: true, waId: true },
          },
          assignedTo: {
            select: {
              id: true,
              email: true,
              role: true,
              user: { select: { name: true, image: true } },
            },
          },
          tags: {
            include: { tag: true },
          },
        },
        orderBy: { lastMessageAt: { sort: "desc", nulls: "last" } },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.conversation.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      data: conversations,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error("[API /inbox GET] Error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to fetch conversations." },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN", "AGENT"] });
  if (!auth.ok) return auth.response;

  try {
    const { conversationId, content } = (await req.json()) as {
      conversationId?: string;
      content?: string;
    };

    if (!conversationId || !content?.trim()) {
      return NextResponse.json(
        { success: false, message: "Conversation ID and message content are required." },
        { status: 400 },
      );
    }

    const trimmedContent = content.trim();

    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, orgId: auth.org.id },
      include: { contact: true },
    });

    if (!conversation) {
      return NextResponse.json(
        { success: false, message: "Conversation not found." },
        { status: 404 },
      );
    }

    // Send via WhatsApp first so the inbox doesn't record undelivered messages as sent.
    try {
      await sendWhatsAppMessage(auth.org.id, conversation.contact.waId, trimmedContent);
    } catch (waError: unknown) {
      const msg = waError instanceof Error ? waError.message : "Failed to deliver WhatsApp message";
      console.error("[API /inbox POST] WhatsApp send failed:", msg);
      return NextResponse.json(
        { success: false, message: `Could not send WhatsApp message: ${msg}` },
        { status: 502 },
      );
    }

    const message = await prisma.message.create({
      data: {
        orgId: auth.org.id,
        conversationId,
        direction: "OUTBOUND",
        content: trimmedContent,
        type: "TEXT",
        senderMemberId: auth.membership.id,
      },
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
    });

    await prisma.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessageAt: message.createdAt,
        lastMessagePreview: trimmedContent.slice(0, 100),
        status: conversation.status === "OPEN" ? "ASSIGNED" : conversation.status,
        assignedToId: conversation.assignedToId ?? auth.membership.id,
      },
    });

    return NextResponse.json({
      success: true,
      data: message,
    });
  } catch (error) {
    console.error("[API /inbox POST] Error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to send message." },
      { status: 500 },
    );
  }
}
