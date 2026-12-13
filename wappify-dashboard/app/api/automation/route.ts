import { NextResponse } from "next/server";
import { AutoAction, AutoTrigger, MatchMode } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";

const VALID_TRIGGERS = new Set<AutoTrigger>(Object.values(AutoTrigger));
const VALID_MATCH_MODES = new Set<MatchMode>(Object.values(MatchMode));
const VALID_ACTIONS = new Set<AutoAction>(Object.values(AutoAction));

export async function GET() {
  const auth = await requireApiContext({ requireOrg: true });
  if (!auth.ok) return auth.response;

  try {
    const rules = await prisma.automationRule.findMany({
      where: { orgId: auth.org.id },
      orderBy: { priority: "asc" },
      include: { tag: true },
    });

    return NextResponse.json({ success: true, data: rules });
  } catch (error: unknown) {
    console.error("[GET /api/automation]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch automation rules." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN"] });
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const {
      name,
      trigger,
      keywords,
      matchMode,
      action,
      responseText,
      tagId,
      priority,
      isActive,
    } = body;

    if (typeof name !== "string" || !name.trim()) {
      return NextResponse.json({ success: false, error: "Rule name is required." }, { status: 400 });
    }
    if (typeof trigger !== "string" || !VALID_TRIGGERS.has(trigger as AutoTrigger)) {
      return NextResponse.json({ success: false, error: "Invalid rule trigger." }, { status: 400 });
    }
    if (typeof action !== "string" || !VALID_ACTIONS.has(action as AutoAction)) {
      return NextResponse.json({ success: false, error: "Invalid rule action." }, { status: 400 });
    }

    const parsedMatchMode: MatchMode =
      typeof matchMode === "string" && VALID_MATCH_MODES.has(matchMode as MatchMode)
        ? (matchMode as MatchMode)
        : "EXACT";

    const normalizedKeywords = Array.isArray(keywords)
      ? keywords.filter((k): k is string => typeof k === "string" && k.trim().length > 0).map((k) => k.trim())
      : [];

    let validTagId: string | null = null;
    if (typeof tagId === "string" && tagId.trim()) {
      const tag = await prisma.tag.findFirst({
        where: { id: tagId.trim(), orgId: auth.org.id },
        select: { id: true },
      });
      if (!tag) {
        return NextResponse.json({ success: false, error: "Selected tag not found." }, { status: 400 });
      }
      validTagId = tag.id;
    }

    const rule = await prisma.automationRule.create({
      data: {
        orgId: auth.org.id,
        name: name.trim(),
        trigger: trigger as AutoTrigger,
        keywords: normalizedKeywords,
        matchMode: parsedMatchMode,
        action: action as AutoAction,
        responseText: typeof responseText === "string" && responseText.trim() ? responseText.trim() : null,
        tagId: validTagId,
        priority: typeof priority === "number" && Number.isFinite(priority) ? Math.trunc(priority) : 0,
        isActive: typeof isActive === "boolean" ? isActive : true,
      },
      include: { tag: true },
    });

    return NextResponse.json({ success: true, data: rule });
  } catch (error: unknown) {
    console.error("[POST /api/automation]", error);
    return NextResponse.json(
      { success: false, error: "Failed to create automation rule." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN"] });
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as { updates?: unknown };
    const { updates } = body;

    if (!Array.isArray(updates)) {
      return NextResponse.json({ success: false, error: "Invalid payload" }, { status: 400 });
    }

    const validUpdates = updates.filter(
      (u): u is { id: string; priority: number } =>
        Boolean(u) &&
        typeof u === "object" &&
        typeof (u as { id?: unknown }).id === "string" &&
        typeof (u as { priority?: unknown }).priority === "number" &&
        Number.isFinite((u as { priority: number }).priority),
    );

    await prisma.$transaction(
      validUpdates.map((update) =>
        prisma.automationRule.updateMany({
          where: { id: update.id, orgId: auth.org.id },
          data: { priority: Math.trunc(update.priority) },
        }),
      ),
    );

    const rules = await prisma.automationRule.findMany({
      where: { orgId: auth.org.id },
      orderBy: { priority: "asc" },
      include: { tag: true },
    });
    return NextResponse.json({ success: true, data: rules });
  } catch (error: unknown) {
    console.error("[PATCH /api/automation]", error);
    return NextResponse.json(
      { success: false, error: "Failed to reorder rules." },
      { status: 500 },
    );
  }
}
