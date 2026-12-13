import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiContext } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireApiContext({ roles: ["OWNER", "ADMIN"] });
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as { planTier?: unknown; upiRef?: unknown };
    const { planTier, upiRef } = body;

    if (typeof planTier !== "string" || !["STARTER", "PRO"].includes(planTier)) {
      return NextResponse.json(
        { success: false, message: "Invalid plan tier. Choose STARTER or PRO." },
        { status: 400 },
      );
    }

    const cleanedUtr = typeof upiRef === "string" ? upiRef.trim() : "";
    if (!/^[A-Za-z0-9]{12,35}$/.test(cleanedUtr)) {
      return NextResponse.json(
        { success: false, message: "Please provide a valid 12–35 character alphanumeric UTR reference." },
        { status: 400 },
      );
    }

    const subscription = await prisma.subscription.upsert({
      where: { orgId: auth.org.id },
      update: {
        planTier: planTier as "STARTER" | "PRO",
        status: "PENDING",
        paymentMethod: "UPI",
        upiTransactionRef: cleanedUtr,
        cancelledAt: null,
      },
      create: {
        orgId: auth.org.id,
        planTier: planTier as "STARTER" | "PRO",
        status: "PENDING",
        paymentMethod: "UPI",
        upiTransactionRef: cleanedUtr,
      },
    });

    return NextResponse.json({ success: true, subscription });
  } catch (error: unknown) {
    console.error("[API /billing/upi] Error:", error);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { success: false, message: "This UTR reference has already been submitted." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { success: false, message: "Failed to submit UPI payment." },
      { status: 500 },
    );
  }
}
