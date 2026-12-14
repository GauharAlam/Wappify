import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@wappify/db";
import { z } from "zod";
import { ApiError, errorResponse } from "@/lib/api";
import { backend } from "@/lib/backend";
import { utrSchema } from "@/lib/schemas";

/** Public: a customer who paid by UPI tells the store which payment was theirs. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { reference } = z.object({ reference: utrSchema }).parse(await request.json().catch(() => null));
    const order = await prisma.order.findUnique({ where: { id }, select: { id: true, orgId: true, status: true } });
    if (!order) throw new ApiError(404, "We couldn't find this bill.");
    if (order.status !== "PENDING") throw new ApiError(409, "This bill doesn't need a payment any more.");

    const reused = await prisma.order.findFirst({
      where: { orgId: order.orgId, paymentReference: reference, id: { not: id } },
      select: { id: true },
    });
    if (reused) throw new ApiError(409, "This UTR was already used for another order. Please check the number.");

    await prisma.order.updateMany({
      where: { id, status: "PENDING" },
      data: { paymentMethod: "UPI", paymentReference: reference, paymentClaimedAt: new Date() },
    });
    // The store sees it in Orders either way; this just gets their attention sooner.
    await backend.orderClaimed(id).catch(() => null);
    return NextResponse.json({ data: null });
  } catch (error) {
    return errorResponse(error, request);
  }
}
