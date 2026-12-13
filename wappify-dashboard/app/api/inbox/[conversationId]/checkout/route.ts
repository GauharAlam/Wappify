import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";
import { sendCheckoutViaBackend } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const checkoutSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(20).default(1),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN", "AGENT"] });
  if (!auth.ok) return auth.response;

  const { conversationId } = await params;

  try {
    const raw = await req.json().catch(() => null);
    const parsed = checkoutSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: parsed.error.issues[0]?.message || "Invalid checkout payload." },
        { status: 400 },
      );
    }

    const { productId, quantity } = parsed.data;

    const [conversation, product] = await Promise.all([
      prisma.conversation.findFirst({
        where: { id: conversationId, orgId: auth.org.id },
        include: { contact: true },
      }),
      prisma.product.findFirst({
        where: { id: productId, orgId: auth.org.id, isActive: true },
      }),
    ]);

    if (!conversation) {
      return NextResponse.json(
        { success: false, message: "Conversation not found." },
        { status: 404 },
      );
    }

    if (!product) {
      return NextResponse.json(
        { success: false, message: "Product not found or inactive." },
        { status: 404 },
      );
    }

    if (product.stock < quantity) {
      return NextResponse.json(
        { success: false, message: `Only ${product.stock} left in stock for ${product.name}.` },
        { status: 409 },
      );
    }

    const checkoutResult = await sendCheckoutViaBackend({
      orgId: auth.org.id,
      to: conversation.contact.waId,
      productId: product.id,
      quantity,
      customerName: conversation.contact.name || undefined,
    });

    await prisma.auditLog.create({
      data: {
        orgId: auth.org.id,
        userId: auth.appUser.id,
        action: "SEND_CHECKOUT_LINK",
        entity: "Order",
        entityId: checkoutResult.orderId,
        metadata: {
          conversationId,
          productId: product.id,
          quantity,
          totalAmount: checkoutResult.totalAmount,
          paymentMode: checkoutResult.paymentMode,
        },
      },
    });

    return NextResponse.json({ success: true, data: checkoutResult });
  } catch (error) {
    console.error("[API /inbox/[id]/checkout POST] Error:", error);
    const message = error instanceof Error ? error.message : "Failed to send checkout link.";
    return NextResponse.json({ success: false, message }, { status: 502 });
  }
}
