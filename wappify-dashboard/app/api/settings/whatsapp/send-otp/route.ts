import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";
import { sendWhatsAppMessage, normalisePhoneNumber } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const hashOtp = (identifier: string, otp: string): string =>
  crypto.createHash("sha256").update(`${identifier}:${otp}`).digest("hex");

export async function POST(req: NextRequest) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN"] });
  if (!auth.ok) return auth.response;

  try {
    const { whatsappNumber } = (await req.json()) as { whatsappNumber?: unknown };

    if (!whatsappNumber || typeof whatsappNumber !== "string") {
      return NextResponse.json(
        { success: false, message: "WhatsApp phone number is required." },
        { status: 400 },
      );
    }

    const cleanedPhone = normalisePhoneNumber(whatsappNumber.trim());

    if (cleanedPhone.length < 10 || cleanedPhone.length > 15) {
      return NextResponse.json(
        {
          success: false,
          message: "Please enter a valid WhatsApp number with country code (e.g., 919876543210).",
        },
        { status: 400 },
      );
    }

    const existingOtherOrg = await prisma.organization.findFirst({
      where: {
        whatsappNumber: cleanedPhone,
        id: { not: auth.org.id },
        whatsappConnected: true,
      },
      select: { id: true },
    });

    if (existingOtherOrg) {
      return NextResponse.json(
        {
          success: false,
          message: "This WhatsApp number is already registered and verified with another store.",
        },
        { status: 409 },
      );
    }

    const identifier = `wa-verify:${auth.org.id}:${cleanedPhone}`;
    const attemptPrefix = `wa-verify-attempts:${auth.org.id}:${cleanedPhone}:`;

    // Enforce a 30s cooldown on OTP issuance
    const latestToken = await prisma.verificationToken.findFirst({
      where: { identifier },
      orderBy: { expires: "desc" },
    });
    if (latestToken) {
      const issuedAtMs = latestToken.expires.getTime() - 10 * 60 * 1000;
      if (Date.now() - issuedAtMs < 30 * 1000) {
        return NextResponse.json(
          { success: false, message: "Please wait a moment before requesting another code." },
          { status: 429 },
        );
      }
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const expires = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.verificationToken.deleteMany({
      where: {
        OR: [
          { identifier },
          { identifier: { startsWith: attemptPrefix } },
        ],
      },
    });

    await prisma.verificationToken.create({
      data: {
        identifier,
        token: hashOtp(identifier, otp),
        expires,
      },
    });

    const otpMessage = `🔐 *Wappify Verification Code*\n\nYour 6-digit verification code is: *${otp}*\n\nThis code will expire in 10 minutes. Please enter it in your dashboard to connect your WhatsApp number.`;

    try {
      await sendWhatsAppMessage(auth.org.id, cleanedPhone, otpMessage);
    } catch (sendError: unknown) {
      console.error("[SEND OTP] WhatsApp send failed:", sendError);
      return NextResponse.json(
        {
          success: false,
          message:
            "Could not deliver WhatsApp message. Please verify the number and ensure your Twilio backend service is active.",
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Verification code sent to your WhatsApp number!",
    });
  } catch (error: unknown) {
    console.error("[API /settings/whatsapp/send-otp] Error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to send verification code." },
      { status: 500 },
    );
  }
}
