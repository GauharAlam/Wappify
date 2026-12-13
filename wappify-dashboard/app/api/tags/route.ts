import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";

export async function GET() {
  const auth = await requireApiContext({ requireOrg: true });
  if (!auth.ok) return auth.response;

  try {
    const tags = await prisma.tag.findMany({
      where: { orgId: auth.org.id },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({ success: true, data: tags });
  } catch (error: unknown) {
    console.error("[GET /api/tags]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch tags." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN", "AGENT"] });
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as { name?: unknown; color?: unknown };
    const { name, color } = body;

    if (typeof name !== "string" || !name.trim()) {
      return NextResponse.json(
        { success: false, error: "Tag name is required." },
        { status: 400 },
      );
    }

    const validColor =
      typeof color === "string" && /^#[0-9a-fA-F]{6}$/.test(color.trim())
        ? color.trim()
        : "#6366f1";

    const tag = await prisma.tag.create({
      data: {
        orgId: auth.org.id,
        name: name.trim(),
        color: validColor,
      },
    });

    return NextResponse.json({ success: true, data: tag });
  } catch (error: unknown) {
    console.error("[POST /api/tags]", error);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { success: false, error: "A tag with this name already exists" },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { success: false, error: "Failed to create tag." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN"] });
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ success: false, error: "Missing tag id" }, { status: 400 });
    }

    const deleted = await prisma.tag.deleteMany({
      where: { id, orgId: auth.org.id },
    });

    if (deleted.count === 0) {
      return NextResponse.json({ success: false, error: "Tag not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("[DELETE /api/tags]", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete tag." },
      { status: 500 },
    );
  }
}
