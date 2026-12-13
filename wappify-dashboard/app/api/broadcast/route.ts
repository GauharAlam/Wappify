import { prisma } from "@/lib/prisma";
import { sendWhatsAppMessage, normalisePhoneNumber } from "@/lib/whatsapp";
import { requireApiContext } from "@/lib/auth-utils";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN"] });
  if (!auth.ok) return auth.response;

  try {
    const { to, message } = (await req.json()) as { to?: string; message?: string };

    if (!to?.trim() || !message?.trim()) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    if (!auth.org.whatsappNumber) {
      return NextResponse.json(
        { error: "WhatsApp not configured. Complete onboarding first." },
        { status: 400 },
      );
    }

    const cleanedTo = normalisePhoneNumber(to.trim());
    const trimmedMessage = message.trim();

    await sendWhatsAppMessage(auth.org.id, cleanedTo, trimmedMessage);

    // Log broadcast in Contact / Conversation / Message so Inbox shows outbound history.
    const contact = await prisma.contact.upsert({
      where: { orgId_waId: { orgId: auth.org.id, waId: cleanedTo } },
      update: {},
      create: { orgId: auth.org.id, waId: cleanedTo },
    });

    const conversation = await prisma.conversation.upsert({
      where: { orgId_contactId: { orgId: auth.org.id, contactId: contact.id } },
      update: {
        lastMessageAt: new Date(),
        lastMessagePreview: trimmedMessage.slice(0, 100),
      },
      create: {
        orgId: auth.org.id,
        contactId: contact.id,
        status: "OPEN",
        lastMessageAt: new Date(),
        lastMessagePreview: trimmedMessage.slice(0, 100),
      },
    });

    await prisma.message.create({
      data: {
        orgId: auth.org.id,
        conversationId: conversation.id,
        direction: "OUTBOUND",
        content: trimmedMessage,
        type: "TEXT",
        senderMemberId: auth.membership.id,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to send message";
    console.error("[Broadcast API] Error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
