import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";
import { normalisePhoneNumber } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const MAX_VERIFY_ATTEMPTS = 5;

const hashOtp = (identifier: string, otp: string): string =>
  crypto.createHash("sha256").update(`${identifier}:${otp}`).digest("hex");

export async function POST(req: NextRequest) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN"] });
  if (!auth.ok) return auth.response;

  try {
    const { whatsappNumber, otp } = (await req.json()) as {
      whatsappNumber?: unknown;
      otp?: unknown;
    };

    if (!whatsappNumber || typeof whatsappNumber !== "string") {
      return NextResponse.json(
        { success: false, message: "WhatsApp phone number is required." },
        { status: 400 },
      );
    }

    if (!otp || typeof otp !== "string" || !/^\d{6}$/.test(otp.trim())) {
      return NextResponse.json(
        { success: false, message: "Please enter the complete 6-digit verification code." },
        { status: 400 },
      );
    }

    const cleanedPhone = normalisePhoneNumber(whatsappNumber.trim());
    const cleanedOtp = otp.trim();
    const identifier = `wa-verify:${auth.org.id}:${cleanedPhone}`;
    const attemptPrefix = `wa-verify-attempts:${auth.org.id}:${cleanedPhone}:`;

    const existingOtp = await prisma.verificationToken.findFirst({
      where: { identifier },
    });

    if (!existingOtp) {
      return NextResponse.json(
        { success: false, message: "No active verification code found. Please request a new code." },
        { status: 400 },
      );
    }

    if (new Date() > existingOtp.expires) {
      await prisma.verificationToken.deleteMany({
        where: { OR: [{ identifier }, { identifier: { startsWith: attemptPrefix } }] },
      });
      return NextResponse.json(
        { success: false, message: "Verification code has expired. Please request a new code." },
        { status: 400 },
      );
    }

    const expectedHash = hashOtp(identifier, cleanedOtp);
    const matches =
      existingOtp.token.length === expectedHash.length &&
      crypto.timingSafeEqual(Buffer.from(existingOtp.token), Buffer.from(expectedHash));

    if (!matches) {
      const failedCount = await prisma.verificationToken.count({
        where: {
          identifier: { startsWith: attemptPrefix },
          expires: { gt: new Date() },
        },
      });

      if (failedCount + 1 >= MAX_VERIFY_ATTEMPTS) {
        await prisma.verificationToken.deleteMany({
          where: { OR: [{ identifier }, { identifier: { startsWith: attemptPrefix } }] },
        });
        return NextResponse.json(
          { success: false, message: "Too many failed verification attempts. Please request a new code." },
          { status: 429 },
        );
      }

      await prisma.verificationToken.create({
        data: {
          identifier: `${attemptPrefix}${failedCount + 1}:${crypto.randomUUID()}`,
          token: crypto.randomUUID(),
          expires: existingOtp.expires,
        },
      });

      return NextResponse.json(
        { success: false, message: "Invalid verification code. Please check and try again." },
        { status: 400 },
      );
    }

    await prisma.verificationToken.deleteMany({
      where: { OR: [{ identifier }, { identifier: { startsWith: attemptPrefix } }] },
    });

    const updatedOrg = await prisma.organization.update({
      where: { id: auth.org.id },
      data: {
        whatsappNumber: cleanedPhone,
        whatsappConnected: true,
      },
      select: {
        id: true,
        whatsappNumber: true,
        whatsappConnected: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: "WhatsApp number verified and connected successfully! 🎉",
      data: updatedOrg,
    });
  } catch (error: unknown) {
    console.error("[API /settings/whatsapp/verify-otp] Error:", error);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { success: false, message: "This WhatsApp number is already connected to another store." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { success: false, message: "Failed to verify code." },
      { status: 500 },
    );
  }
}
