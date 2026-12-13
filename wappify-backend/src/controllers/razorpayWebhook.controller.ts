import crypto from "crypto";
import { Request, Response } from "express";
import { cancelOrderByPaymentLink, markOrderAsPaid } from "../services/order.service";
import { sendTextMessage } from "../services/whatsapp.service";
import { logMessage } from "../services/chatLog.service";

const verifyRazorpaySignature = (rawBody: Buffer, signature: string): boolean => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      console.error("[RAZORPAY WEBHOOK] RAZORPAY_WEBHOOK_SECRET is missing in production.");
      return false;
    }
    console.warn("[RAZORPAY WEBHOOK] Signature verification is disabled outside production.");
    return true;
  }

  if (!signature) {
    console.warn("[RAZORPAY WEBHOOK] No X-Razorpay-Signature header present in request");
    return false;
  }

  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  const expectedBuffer = Buffer.from(expectedSignature);
  const receivedBuffer = Buffer.from(signature);
  return (
    expectedBuffer.length === receivedBuffer.length &&
    crypto.timingSafeEqual(expectedBuffer, receivedBuffer)
  );
};

export const receiveRazorpayWebhook = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const signature = req.header("x-razorpay-signature") || "";
  const rawBody = req.body as Buffer;

  if (!verifyRazorpaySignature(rawBody, signature)) {
    res.status(400).json({ success: false, message: "Invalid webhook signature" });
    return;
  }

  let event: any;
  try {
    event = JSON.parse(rawBody.toString("utf-8"));
  } catch (parseError) {
    console.error("[RAZORPAY WEBHOOK] Failed to parse raw body as JSON:", parseError);
    res.status(400).json({ success: false, message: "Invalid JSON body" });
    return;
  }

  console.log(`[RAZORPAY WEBHOOK] Received ${event?.event || "unknown"}.`);

  try {
    switch (event?.event) {
      case "payment_link.paid": {
        const paymentLinkEntity = event?.payload?.payment_link?.entity;
        const paymentEntity = event?.payload?.payment?.entity;

        const razorpayPaymentLinkId: string = paymentLinkEntity?.id || "";
        const razorpayPaymentId: string = paymentEntity?.id || "";
        const amountPaidPaise: number | undefined =
          typeof paymentEntity?.amount === "number" ? paymentEntity.amount : undefined;
        const currency: string = paymentEntity?.currency || "INR";
        const method: string = paymentEntity?.method || "N/A";

        if (!razorpayPaymentLinkId || !razorpayPaymentId) {
          console.warn("[RAZORPAY WEBHOOK] Missing payment link ID or payment ID");
          res.status(200).json({ success: true, message: "Ignored incomplete payload" });
          return;
        }

        const updatedOrder = await markOrderAsPaid(
          razorpayPaymentLinkId,
          razorpayPaymentId,
          amountPaidPaise,
        );

        if (!updatedOrder) {
          res.status(200).json({ success: true, message: "Order already processed or not found" });
          return;
        }

        const contactWaId = updatedOrder.contact.waId;
        const contactName = updatedOrder.contact.name || "";

        const itemSummary = updatedOrder.items
          .map(
            (item) =>
              `  • ${item.quantity}x ${item.product.name} — ₹${Number(item.priceAtTime) * item.quantity}`,
          )
          .join("\n");

        const shortOrderId = updatedOrder.id.slice(0, 8).toUpperCase();

        const confirmationMessage = [
          `✅ *Payment Confirmed!* 🎉`,
          ``,
          `Bahut shukriya ${contactName}! Aapka payment successfully receive ho gaya hai.`,
          ``,
          `🧾 *Order Details:*`,
          `Order ID : #${shortOrderId}`,
          ``,
          `📦 Items:`,
          itemSummary,
          ``,
          `💰 Total Paid: ₹${Number(updatedOrder.totalAmount)} ${currency}`,
          `🏦 Payment via: ${method.toUpperCase()}`,
          ``,
          `🚚 Aapka order *3-5 business days* mein deliver ho jayega!`,
          ``,
          `Koi sawaal ho toh yahan message karein — hum hamesha available hain. 😊`,
        ].join("\n");

        // DB state is committed above; acknowledge 200 even if outbound notification fails.
        try {
          await sendTextMessage(updatedOrder.orgId, contactWaId, confirmationMessage);
          await logMessage(
            updatedOrder.orgId,
            contactWaId,
            "bot",
            confirmationMessage,
            contactName || undefined,
          );
        } catch (notifyErr) {
          console.error(
            "[RAZORPAY WEBHOOK] Order marked PAID, but WhatsApp confirmation failed:",
            notifyErr,
          );
        }

        res.status(200).json({ success: true, message: "Payment confirmed" });
        return;
      }

      case "payment_link.cancelled":
      case "payment_link.expired": {
        const linkId: string = event?.payload?.payment_link?.entity?.id || "";
        if (linkId) {
          await cancelOrderByPaymentLink(linkId);
        }
        res.status(200).json({ success: true, message: "Webhook processed" });
        return;
      }

      case "payment.failed": {
        const failedPaymentId: string = event?.payload?.payment?.entity?.id || "unknown";
        const errorDescription: string =
          event?.payload?.payment?.entity?.error_description || "Unknown error";
        console.warn(`[RAZORPAY WEBHOOK] Payment ${failedPaymentId} failed: ${errorDescription}`);
        res.status(200).json({ success: true, message: "Webhook processed" });
        return;
      }

      default: {
        res.status(200).json({ success: true, message: "Unhandled event ignored" });
        return;
      }
    }
  } catch (processingError) {
    console.error("[RAZORPAY WEBHOOK] Error processing event:", processingError);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: "Webhook processing failed" });
    }
  }
};
