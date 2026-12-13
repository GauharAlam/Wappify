import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";
import { normalisePhoneNumber } from "@/lib/whatsapp";

export async function GET(request: Request) {
  const auth = await requireApiContext({ requireOrg: true });
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim();

    const contacts = await prisma.contact.findMany({
      where: {
        orgId: auth.org.id,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { waId: { contains: search } },
                { email: { contains: search, mode: "insensitive" } },
                { phone: { contains: search } },
              ],
            }
          : {}),
      },
      orderBy: { updatedAt: "desc" },
      include: {
        _count: {
          select: { conversations: true, orders: true },
        },
      },
    });

    return NextResponse.json({ success: true, data: contacts });
  } catch (error: unknown) {
    console.error("[GET /api/contacts]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch contacts." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN", "AGENT"] });
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const { name, waId, email, phone, notes } = body;

    if (typeof waId !== "string" || !waId.trim()) {
      return NextResponse.json(
        { success: false, error: "WhatsApp ID (phone number) is required." },
        { status: 400 },
      );
    }

    const cleanedWaId = normalisePhoneNumber(waId.trim());
    if (cleanedWaId.length < 10 || cleanedWaId.length > 15) {
      return NextResponse.json(
        { success: false, error: "Enter a valid WhatsApp ID with country code (10–15 digits)." },
        { status: 400 },
      );
    }

    const contact = await prisma.contact.create({
      data: {
        orgId: auth.org.id,
        waId: cleanedWaId,
        name: typeof name === "string" && name.trim() ? name.trim() : null,
        email: typeof email === "string" && email.trim() ? email.trim().toLowerCase() : null,
        phone: typeof phone === "string" && phone.trim() ? phone.trim() : null,
        notes: typeof notes === "string" && notes.trim() ? notes.trim() : null,
      },
    });

    return NextResponse.json({ success: true, data: contact });
  } catch (error: unknown) {
    console.error("[POST /api/contacts]", error);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { success: false, error: "A contact with this WhatsApp ID already exists" },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { success: false, error: "Failed to create contact." },
      { status: 500 },
    );
  }
}
