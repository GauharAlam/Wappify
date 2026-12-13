import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

const tagMutationSchema = z.object({
  action: z.enum(["attach", "detach"]),
  tagId: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(32).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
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
    const parsed = tagMutationSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: parsed.error.issues[0]?.message || "Invalid tag request." },
        { status: 400 },
      );
    }

    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, orgId: auth.org.id },
      select: { id: true },
    });

    if (!conversation) {
      return NextResponse.json(
        { success: false, message: "Conversation not found." },
        { status: 404 },
      );
    }

    const { action, tagId, name, color } = parsed.data;

    if (action === "detach") {
      if (!tagId) {
        return NextResponse.json(
          { success: false, message: "tagId is required to detach a tag." },
          { status: 400 },
        );
      }

      const tag = await prisma.tag.findFirst({
        where: { id: tagId, orgId: auth.org.id },
        select: { id: true },
      });

      if (!tag) {
        return NextResponse.json({ success: false, message: "Tag not found." }, { status: 404 });
      }

      await prisma.conversationTag.deleteMany({
        where: { conversationId, tagId: tag.id },
      });
    } else {
      let resolvedTagId = tagId;

      if (resolvedTagId) {
        const existingTag = await prisma.tag.findFirst({
          where: { id: resolvedTagId, orgId: auth.org.id },
          select: { id: true },
        });
        if (!existingTag) {
          return NextResponse.json({ success: false, message: "Tag not found." }, { status: 404 });
        }
      } else if (name) {
        const upsertedTag = await prisma.tag.upsert({
          where: { orgId_name: { orgId: auth.org.id, name } },
          update: {},
          create: {
            orgId: auth.org.id,
            name,
            color: color || "#059669",
          },
        });
        resolvedTagId = upsertedTag.id;
      } else {
        return NextResponse.json(
          { success: false, message: "Provide tagId or name to attach a tag." },
          { status: 400 },
        );
      }

      await prisma.conversationTag.upsert({
        where: {
          conversationId_tagId: {
            conversationId,
            tagId: resolvedTagId,
          },
        },
        update: {},
        create: {
          conversationId,
          tagId: resolvedTagId,
        },
      });
    }

    const [updatedTags, orgTags] = await Promise.all([
      prisma.conversationTag.findMany({
        where: { conversationId },
        include: { tag: true },
      }),
      prisma.tag.findMany({
        where: { orgId: auth.org.id },
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: { tags: updatedTags, orgTags },
    });
  } catch (error) {
    console.error("[API /inbox/[id]/tags POST] Error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to update conversation tags." },
      { status: 500 },
    );
  }
}
