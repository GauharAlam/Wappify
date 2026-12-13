import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { requireApiContext } from "@/lib/auth-utils";
import { generateStoreCode } from "@/lib/store-code";
import { encryptSecret, maskSecret } from "@/lib/crypto";
import { normalisePhoneNumber } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiContext({ requireOrg: true });
  if (!auth.ok) return auth.response;

  try {
    const org = await prisma.organization.findUnique({
      where: { id: auth.org.id },
      select: {
        id: true,
        name: true,
        slug: true,
        whatsappNumber: true,
        storeCode: true,
        whatsappConnected: true,
        razorpayKeyId: true,
        razorpayKeySecret: true,
        upiId: true,
        aiContext: true,
        businessHoursSchedule: true,
        timezone: true,
        logoUrl: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!org) {
      return NextResponse.json(
        { success: false, message: "Organization not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        ...org,
        razorpayKeySecret: maskSecret(org.razorpayKeySecret),
        createdAt: org.createdAt.toISOString(),
        updatedAt: org.updatedAt.toISOString(),
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[API /settings GET] Error:", message);
    return NextResponse.json(
      { success: false, message: "Failed to fetch settings." },
      { status: 500 },
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiContext({ requireOrg: false });
  if (!auth.ok) return auth.response;

  const existingOrg = auth.org;

  if (existingOrg && (!auth.membership || !["OWNER", "ADMIN"].includes(auth.membership.role))) {
    return NextResponse.json(
      { success: false, message: "Only owners and admins can update store settings." },
      { status: 403 },
    );
  }

  try {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid JSON body." },
        { status: 400 },
      );
    }

    const {
      name,
      whatsappNumber,
      razorpayKeyId,
      razorpayKeySecret,
      upiId,
      aiContext,
      businessHoursSchedule,
    } = body;

    const MAX_TOKEN_LENGTH = 500;
    const MAX_NAME_LENGTH = 100;
    const MAX_CONTEXT_LENGTH = 5000;

    if (typeof name === "string" && name.trim().length > MAX_NAME_LENGTH) {
      return NextResponse.json(
        { success: false, message: `Business name must be under ${MAX_NAME_LENGTH} characters.` },
        { status: 400 },
      );
    }

    if (typeof razorpayKeyId === "string" && razorpayKeyId.trim().length > MAX_TOKEN_LENGTH) {
      return NextResponse.json(
        { success: false, message: "Razorpay key ID exceeds maximum allowed length." },
        { status: 400 },
      );
    }

    if (typeof razorpayKeySecret === "string" && razorpayKeySecret.length > MAX_TOKEN_LENGTH) {
      return NextResponse.json(
        { success: false, message: "Razorpay key secret exceeds maximum allowed length." },
        { status: 400 },
      );
    }

    if (typeof upiId === "string" && upiId.trim().length > 100) {
      return NextResponse.json(
        { success: false, message: "UPI ID must be under 100 characters." },
        { status: 400 },
      );
    }

    if (typeof aiContext === "string" && aiContext.length > MAX_CONTEXT_LENGTH) {
      return NextResponse.json(
        { success: false, message: `AI context must be under ${MAX_CONTEXT_LENGTH} characters.` },
        { status: 400 },
      );
    }

    if (
      businessHoursSchedule !== undefined &&
      (typeof businessHoursSchedule !== "object" ||
        businessHoursSchedule === null ||
        Array.isArray(businessHoursSchedule))
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid business hours schedule." },
        { status: 400 },
      );
    }

    const normalizedWa =
      typeof whatsappNumber === "string" && whatsappNumber.trim()
        ? normalisePhoneNumber(whatsappNumber.trim())
        : null;

    if (normalizedWa !== null && (normalizedWa.length < 10 || normalizedWa.length > 15)) {
      return NextResponse.json(
        { success: false, message: "Enter a valid WhatsApp number with country code (10–15 digits)." },
        { status: 400 },
      );
    }

    const nextName =
      (typeof name === "string" && name.trim()) ||
      existingOrg?.name ||
      auth.appUser.name ||
      "My Store";

    const nextWhatsappNumber = normalizedWa || existingOrg?.whatsappNumber || null;

    if (!existingOrg && !nextWhatsappNumber) {
      return NextResponse.json(
        { success: false, message: "WhatsApp number is required to create a store." },
        { status: 400 },
      );
    }

    const updateData: Prisma.OrganizationUpdateInput = {};

    if (typeof name === "string" && name.trim()) {
      updateData.name = name.trim();
      if (existingOrg && !existingOrg.storeCode) {
        updateData.storeCode = generateStoreCode(name.trim());
      }
    }

    if (normalizedWa) {
      updateData.whatsappNumber = normalizedWa;
      if (existingOrg && normalizedWa !== existingOrg.whatsappNumber) {
        updateData.whatsappConnected = false;
      }
    }

    if (typeof razorpayKeyId === "string") {
      updateData.razorpayKeyId = razorpayKeyId.trim() || null;
    }

    if (
      typeof razorpayKeySecret === "string" &&
      razorpayKeySecret.trim() &&
      !razorpayKeySecret.includes("•")
    ) {
      updateData.razorpayKeySecret = encryptSecret(razorpayKeySecret.trim());
    }

    if (typeof upiId === "string") {
      updateData.upiId = upiId.trim() || null;
    }

    if (typeof aiContext === "string") {
      updateData.aiContext = aiContext.trim() || null;
    }

    if (businessHoursSchedule !== undefined) {
      updateData.businessHoursSchedule = businessHoursSchedule as Prisma.InputJsonValue;
    }

    if (existingOrg && Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { success: false, message: "No valid fields provided for update." },
        { status: 400 },
      );
    }

    const updated = existingOrg
      ? await prisma.organization.update({
          where: { id: existingOrg.id },
          data: updateData,
          select: {
            id: true,
            name: true,
            whatsappNumber: true,
            storeCode: true,
            whatsappConnected: true,
            razorpayKeyId: true,
            upiId: true,
            aiContext: true,
            businessHoursSchedule: true,
            updatedAt: true,
          },
        })
      : await prisma.$transaction(async (tx) => {
          const initialCode = generateStoreCode(nextName);
          const newOrg = await tx.organization.create({
            data: {
              name: nextName,
              whatsappNumber: nextWhatsappNumber!,
              storeCode: initialCode,
              slug: `${initialCode.toLowerCase()}-${Date.now().toString(36)}`,
              razorpayKeyId:
                typeof razorpayKeyId === "string" ? razorpayKeyId.trim() || null : null,
              razorpayKeySecret:
                typeof razorpayKeySecret === "string" &&
                razorpayKeySecret.trim() &&
                !razorpayKeySecret.includes("•")
                  ? encryptSecret(razorpayKeySecret.trim())
                  : null,
              upiId: typeof upiId === "string" ? upiId.trim() || null : null,
              aiContext: typeof aiContext === "string" ? aiContext.trim() || null : null,
              businessHoursSchedule:
                businessHoursSchedule !== undefined
                  ? (businessHoursSchedule as Prisma.InputJsonValue)
                  : undefined,
            },
            select: {
              id: true,
              name: true,
              whatsappNumber: true,
              storeCode: true,
              whatsappConnected: true,
              razorpayKeyId: true,
              upiId: true,
              aiContext: true,
              businessHoursSchedule: true,
              updatedAt: true,
            },
          });

          await tx.orgMember.create({
            data: {
              orgId: newOrg.id,
              userId: auth.appUser.id,
              email: auth.appUser.email!,
              role: "OWNER",
              joinedAt: new Date(),
            },
          });

          return newOrg;
        });

    return NextResponse.json({
      success: true,
      message: "Settings updated successfully.",
      data: {
        ...updated,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error: unknown) {
    console.error("[API /settings PATCH] Error:", error);

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { success: false, message: "This WhatsApp number or Store Code is already in use." },
        { status: 409 },
      );
    }

    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { success: false, message: `Failed to update settings: ${message}` },
      { status: 500 },
    );
  }
}
