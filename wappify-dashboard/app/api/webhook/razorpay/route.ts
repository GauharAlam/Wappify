import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Legacy order Razorpay webhook endpoint — DEPRECATED.
 * Customer order payments are handled by the Express backend at
 * `/api/webhooks/razorpay` (`payment_link.paid`). Returning 410 ensures
 * misconfigured Razorpay webhooks fail visibly rather than dropping events.
 */
export async function POST() {
  console.warn("[Razorpay Webhook] Deprecated dashboard order webhook received a POST.");
  return NextResponse.json(
    {
      error: "Webhook endpoint moved. Configure Razorpay order webhooks to use the backend /api/webhooks/razorpay endpoint.",
    },
    { status: 410 },
  );
}
