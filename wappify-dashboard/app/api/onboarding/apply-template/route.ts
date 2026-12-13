import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";
import { ONBOARDING_TEMPLATES } from "@/lib/templates";
import { generateStoreCode } from "@/lib/store-code";
import { normalisePhoneNumber } from "@/lib/whatsapp";
import { Prisma } from "@prisma/client";

async function findUniqueStoreCodeAndSlug(
  tx: Prisma.TransactionClient,
  businessName: string,
): Promise<{ storeCode: string; slug: string }> {
  const baseCode = generateStoreCode(businessName);
  const existingCode = await tx.organization.findFirst({
    where: { OR: [{ storeCode: baseCode }, { slug: baseCode.toLowerCase() }] },
    select: { id: true },
  });

  if (!existingCode) {
    return { storeCode: baseCode, slug: baseCode.toLowerCase() };
  }

  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const uniqueCode = `${baseCode.slice(0, 8)}${suffix}`;
  return { storeCode: uniqueCode, slug: uniqueCode.toLowerCase() };
}

export async function POST(req: Request) {
  const auth = await requireApiContext({ requireOrg: false });
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      templateId?: string;
      businessName?: string;
      whatsappNumber?: string;
      aiContext?: string;
    };
    const { templateId, businessName, whatsappNumber, aiContext } = body;

    if (!templateId || !businessName?.trim() || !whatsappNumber?.trim()) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const cleanedWaNumber = normalisePhoneNumber(whatsappNumber.trim());
    if (cleanedWaNumber.length < 10 || cleanedWaNumber.length > 15) {
      return NextResponse.json(
        { error: "Please enter a valid WhatsApp number with country code (10–15 digits)." },
        { status: 400 },
      );
    }

    const template = ONBOARDING_TEMPLATES.find((t) => t.id === templateId);
    if (!template) {
      return NextResponse.json({ error: "Invalid template ID" }, { status: 400 });
    }

    const existingOrg = auth.org;

    if (existingOrg?.onboardingCompleted) {
      return NextResponse.json({ success: true, redirect: "/inbox", message: "Already onboarded." });
    }

    const finalAiContext = aiContext?.trim() || template.defaultAiContext;

    await prisma.$transaction(async (tx) => {
      let targetOrgId = existingOrg?.id;

      if (!targetOrgId) {
        const { storeCode, slug } = await findUniqueStoreCodeAndSlug(tx, businessName.trim());
        const newOrg = await tx.organization.create({
          data: {
            name: businessName.trim(),
            whatsappNumber: cleanedWaNumber,
            storeCode,
            slug,
            aiContext: finalAiContext,
            selectedTemplate: templateId,
            onboardingCompleted: true,
          },
        });
        targetOrgId = newOrg.id;

        await tx.orgMember.create({
          data: {
            orgId: targetOrgId,
            userId: auth.appUser.id,
            email: auth.appUser.email!,
            role: "OWNER",
            joinedAt: new Date(),
          },
        });
      } else {
        await tx.organization.update({
          where: { id: targetOrgId },
          data: {
            name: businessName.trim(),
            whatsappNumber: cleanedWaNumber,
            aiContext: finalAiContext,
            selectedTemplate: templateId,
            onboardingCompleted: true,
          },
        });
      }

      if (template.defaultTags.length > 0) {
        await tx.tag.createMany({
          data: template.defaultTags.map((t) => ({
            orgId: targetOrgId!,
            name: t.name,
            color: t.color,
          })),
          skipDuplicates: true,
        });
      }

      const existingRules = await tx.automationRule.findMany({
        where: { orgId: targetOrgId, source: "template" },
      });

      if (existingRules.length === 0 && template.defaultRules.length > 0) {
        await tx.automationRule.createMany({
          data: template.defaultRules.map((r) => ({
            orgId: targetOrgId!,
            name: r.name,
            isActive: true,
            priority: r.priority,
            trigger: r.trigger,
            matchMode: r.matchMode,
            keywords: r.keywords,
            action: r.action,
            responseText: r.responseText || null,
            source: "template",
            templateId,
          })),
        });
      }
    });

    return NextResponse.json({ success: true, redirect: "/inbox" });
  } catch (error: unknown) {
    console.error("[API /onboarding/apply-template] Error:", error);

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "The provided WhatsApp number or Store name is already registered." },
        { status: 400 },
      );
    }

    const message = error instanceof Error ? error.message : "Failed to complete onboarding";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
