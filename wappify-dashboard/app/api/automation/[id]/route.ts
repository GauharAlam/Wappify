import { NextResponse } from "next/server";
import { AutoAction, AutoTrigger, MatchMode, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";

const VALID_TRIGGERS = new Set<AutoTrigger>(Object.values(AutoTrigger));
const VALID_MATCH_MODES = new Set<MatchMode>(Object.values(MatchMode));
const VALID_ACTIONS = new Set<AutoAction>(Object.values(AutoAction));

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiContext({ requireOrg: true });
  if (!auth.ok) return auth.response;

  try {
    const { id: ruleId } = await params;

    const rule = await prisma.automationRule.findFirst({
      where: { id: ruleId, orgId: auth.org.id },
      include: { tag: true },
    });

    if (!rule) {
      return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: rule });
  } catch (error: unknown) {
    console.error("[GET /api/automation/[id]]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch rule." },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN"] });
  if (!auth.ok) return auth.response;

  try {
    const { id: ruleId } = await params;

    const existing = await prisma.automationRule.findFirst({
      where: { id: ruleId, orgId: auth.org.id },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: "Rule not found." }, { status: 404 });
    }

    const body = (await request.json()) as Record<string, unknown>;
    const updateData: Prisma.AutomationRuleUncheckedUpdateInput = {};

    if (typeof body.name === "string") {
      if (!body.name.trim()) {
        return NextResponse.json({ success: false, error: "Rule name cannot be empty." }, { status: 400 });
      }
      updateData.name = body.name.trim();
    }

    if (typeof body.isActive === "boolean") {
      updateData.isActive = body.isActive;
    }

    if (typeof body.priority === "number" && Number.isFinite(body.priority)) {
      updateData.priority = Math.trunc(body.priority);
    }

    if (body.trigger !== undefined) {
      if (typeof body.trigger !== "string" || !VALID_TRIGGERS.has(body.trigger as AutoTrigger)) {
        return NextResponse.json({ success: false, error: "Invalid rule trigger." }, { status: 400 });
      }
      updateData.trigger = body.trigger as AutoTrigger;
    }

    if (body.matchMode !== undefined) {
      if (typeof body.matchMode !== "string" || !VALID_MATCH_MODES.has(body.matchMode as MatchMode)) {
        return NextResponse.json({ success: false, error: "Invalid match mode." }, { status: 400 });
      }
      updateData.matchMode = body.matchMode as MatchMode;
    }

    if (body.action !== undefined) {
      if (typeof body.action !== "string" || !VALID_ACTIONS.has(body.action as AutoAction)) {
        return NextResponse.json({ success: false, error: "Invalid rule action." }, { status: 400 });
      }
      updateData.action = body.action as AutoAction;
    }

    if (Array.isArray(body.keywords)) {
      updateData.keywords = body.keywords
        .filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        .map((k) => k.trim());
    }

    if (body.responseText !== undefined) {
      updateData.responseText =
        typeof body.responseText === "string" && body.responseText.trim()
          ? body.responseText.trim()
          : null;
    }

    if (body.tagId !== undefined) {
      if (body.tagId === null || body.tagId === "") {
        updateData.tagId = null;
      } else if (typeof body.tagId === "string") {
        const tag = await prisma.tag.findFirst({
          where: { id: body.tagId, orgId: auth.org.id },
          select: { id: true },
        });
        if (!tag) {
          return NextResponse.json({ success: false, error: "Selected tag not found." }, { status: 400 });
        }
        updateData.tagId = tag.id;
      }
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ success: false, error: "No valid fields to update." }, { status: 400 });
    }

    const rule = await prisma.automationRule.update({
      where: { id: existing.id },
      data: updateData,
      include: { tag: true },
    });

    return NextResponse.json({ success: true, data: rule });
  } catch (error: unknown) {
    console.error("[PATCH /api/automation/[id]]", error);
    return NextResponse.json(
      { success: false, error: "Failed to update automation rule." },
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
    const { id: ruleId } = await params;

    const deleted = await prisma.automationRule.deleteMany({
      where: { id: ruleId, orgId: auth.org.id },
    });

    if (deleted.count === 0) {
      return NextResponse.json({ success: false, error: "Rule not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("[DELETE /api/automation/[id]]", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete automation rule." },
      { status: 500 },
    );
  }
}
