import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiContext({ requireOrg: true });
  if (!auth.ok) return auth.response;

  try {
    const { id: contactId } = await params;

    const contact = await prisma.contact.findFirst({
      where: { id: contactId, orgId: auth.org.id },
      include: {
        conversations: {
          orderBy: { lastMessageAt: "desc" },
          take: 5,
        },
        orders: {
          orderBy: { createdAt: "desc" },
          take: 5,
        },
      },
    });

    if (!contact) {
      return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: contact });
  } catch (error: unknown) {
    console.error("[GET /api/contacts/[id]]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch contact." },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN", "AGENT"] });
  if (!auth.ok) return auth.response;

  try {
    const { id: contactId } = await params;
    const existing = await prisma.contact.findFirst({
      where: { id: contactId, orgId: auth.org.id },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: "Contact not found." }, { status: 404 });
    }

    const body = (await request.json()) as Record<string, unknown>;
    const updateData: Prisma.ContactUpdateInput = {};

    if (typeof body.name === "string") {
      updateData.name = body.name.trim() || null;
    }
    if (typeof body.email === "string") {
      updateData.email = body.email.trim().toLowerCase() || null;
    }
    if (typeof body.phone === "string") {
      updateData.phone = body.phone.trim() || null;
    }
    if (typeof body.notes === "string") {
      updateData.notes = body.notes.trim() || null;
    }

    const contact = await prisma.contact.update({
      where: { id: existing.id },
      data: updateData,
    });

    return NextResponse.json({ success: true, data: contact });
  } catch (error: unknown) {
    console.error("[PATCH /api/contacts/[id]]", error);
    return NextResponse.json(
      { success: false, error: "Failed to update contact." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN"] });
  if (!auth.ok) return auth.response;

  try {
    const { id: contactId } = await params;

    const deleted = await prisma.contact.deleteMany({
      where: { id: contactId, orgId: auth.org.id },
    });

    if (deleted.count === 0) {
      return NextResponse.json({ success: false, error: "Contact not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("[DELETE /api/contacts/[id]]", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete contact." },
      { status: 500 },
    );
  }
}
