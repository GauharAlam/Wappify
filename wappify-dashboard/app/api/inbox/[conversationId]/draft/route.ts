import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";
import { generateAgentDraftReply } from "@/lib/ai-draft";

export const dynamic = "force-dynamic";

const draftSchema = z.object({
  instruction: z.string().max(300).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN", "AGENT"] });
  if (!auth.ok) return auth.response;

  const { conversationId } = await params;

  try {
    const raw = await req.json().catch(() => ({}));
    const parsed = draftSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: parsed.error.issues[0]?.message || "Invalid draft request." },
        { status: 400 },
      );
    }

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

    const [recentMessages, products, recentOrders] = await Promise.all([
      prisma.message.findMany({
        where: { conversationId, orgId: auth.org.id },
        orderBy: { createdAt: "desc" },
        take: 15,
        select: { direction: true, senderMemberId: true, content: true },
      }),
      prisma.product.findMany({
        where: { orgId: auth.org.id, isActive: true },
        orderBy: { createdAt: "desc" },
        take: 15,
        select: { name: true, price: true, stock: true },
      }),
      prisma.order.findMany({
        where: { orgId: auth.org.id, contactId: conversation.contactId },
        orderBy: { createdAt: "desc" },
        take: 3,
        select: { id: true, status: true, totalAmount: true },
      }),
    ]);

    const draft = await generateAgentDraftReply({
      storeName: auth.org.name,
      aiContext: auth.org.aiContext,
      customerName: conversation.contact.name,
      messages: recentMessages.reverse(),
      products: products.map((p) => ({
        name: p.name,
        price: Number(p.price),
        stock: p.stock,
      })),
      recentOrders: recentOrders.map((o) => ({
        id: o.id,
        status: o.status,
        totalAmount: Number(o.totalAmount),
      })),
      instruction: parsed.data.instruction,
    });

    return NextResponse.json({ success: true, data: { draft } });
  } catch (error) {
    console.error("[API /inbox/[id]/draft POST] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to generate AI draft.";
    const status = message.includes("GEMINI_API_KEY") ? 503 : 500;
    return NextResponse.json({ success: false, message }, { status });
  }
}
