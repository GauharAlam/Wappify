import { prisma } from "../lib/prisma";
import { routeMessage } from "./messageRouter.service";
import { redis } from "../lib/redis";
import { normaliseTwilioWhatsAppNumber, sendTwilioTextMessage } from "./twilioWhatsapp.service";

const POLL_INTERVAL_MS = Number(process.env.WEBHOOK_QUEUE_POLL_MS || 2_000);
const MAX_QUEUE_ATTEMPTS = Number(process.env.WEBHOOK_QUEUE_MAX_ATTEMPTS || 5);
const COMPLETED_EVENT_RETENTION_DAYS = Number(process.env.WEBHOOK_EVENT_RETENTION_DAYS || 14);

export const getShareableLink = (storeCode: string): string => {
  const waNumber = process.env.TWILIO_WHATSAPP_NUMBER || "";
  return `https://wa.me/${waNumber}?text=STORE-${storeCode}`;
};

interface ParsedTwilioMessage {
  from: string;
  messageId: string;
  customerName?: string;
  messageType: string;
  textBody?: string;
  phoneNumber: string;
}

const parseTwilioPayload = (payload: Record<string, string>): ParsedTwilioMessage | null => {
  try {
    if (!payload.From?.startsWith("whatsapp:")) return null;

    return {
      from: normaliseTwilioWhatsAppNumber(payload.From),
      messageId: payload.MessageSid || "",
      customerName: payload.ProfileName || undefined,
      messageType: Number(payload.NumMedia || "0") > 0 ? "media" : "text",
      textBody: payload.Body || undefined,
      phoneNumber: normaliseTwilioWhatsAppNumber(payload.To || ""),
    };
  } catch (err) {
    console.error("[QUEUE PROCESSOR] Failed to parse Twilio payload:", err);
    return null;
  }
};

const STORE_CODE_REGEX = /^STORE[-_]?(\w+)$/i;

const resolveMerchant = async (
  from: string,
  textBody?: string,
): Promise<{ orgId: string; isNewStoreLink: boolean } | null> => {
  if (textBody) {
    const match = textBody.trim().match(STORE_CODE_REGEX);
    if (match) {
      const code = match[1];
      const merchant = await prisma.organization.findFirst({
        where: { storeCode: { equals: code, mode: "insensitive" } },
        select: { id: true },
      });

      if (merchant) {
        await redis.setex(`route:${from}`, 86400, merchant.id).catch((e) => console.warn("Redis set failed", e));
        return { orgId: merchant.id, isNewStoreLink: true };
      }

      console.warn(`[QUEUE PROCESSOR] Unknown store code: "${code}"`);
      return null;
    }
  }

  try {
    const cachedMerchantId = await redis.get(`route:${from}`);
    if (cachedMerchantId) {
      redis.expire(`route:${from}`, 86400).catch(() => {});
      return { orgId: cachedMerchantId, isNewStoreLink: false };
    }
  } catch (err) {
    console.warn("[QUEUE PROCESSOR] Redis get failed, bypassing cache", err);
  }

  const previousChat = await prisma.message.findFirst({
    where: { conversation: { contact: { waId: from } } },
    orderBy: { createdAt: "desc" },
    select: { orgId: true },
  });

  if (previousChat) {
    await redis.setex(`route:${from}`, 86400, previousChat.orgId).catch(() => {});
    return { orgId: previousChat.orgId, isNewStoreLink: false };
  }

  const merchantCount = await prisma.organization.count();
  if (merchantCount === 1) {
    const merchant = await prisma.organization.findFirst({ select: { id: true } });
    if (merchant) {
      await redis.setex(`route:${from}`, 86400, merchant.id).catch(() => {});
      return { orgId: merchant.id, isNewStoreLink: false };
    }
  }

  return null;
};

async function processJob(jobId: string, payload: any) {
  const parsed = parseTwilioPayload(payload);
  if (!parsed) return;

  const { from, messageId, customerName, messageType, textBody } = parsed;
  if (!from) return;

  console.log(`[QUEUE PROCESSOR] Processing WhatsApp message ${messageId || jobId}.`);

  const resolution = await resolveMerchant(from, textBody);

  if (!resolution) {
    console.warn("[QUEUE PROCESSOR] Could not resolve a merchant for an incoming message.");
    try {
      await sendTwilioTextMessage(
        from,
        "👋 Welcome to Wappify!\n\nIt looks like you reached us without a store link. Please ask the merchant for their WhatsApp store link to get started. 🙏",
      );
    } catch (e) {
      console.error("[QUEUE PROCESSOR] Failed to send unrouted-customer message:", e);
    }
    return;
  }

  const { orgId, isNewStoreLink } = resolution;

  if (isNewStoreLink) {
    await routeMessage(orgId, from, "hi", customerName);
    return;
  }

  if (messageType !== "text") {
    await routeMessage(orgId, from, "", customerName, true);
    return;
  }

  if (textBody) {
    await routeMessage(orgId, from, textBody.trim(), customerName, false);
  }
}

export async function runQueueProcessor() {
  console.log("⚡ Queue Processor Initialized (Twilio WhatsApp mode)");

  let isProcessing = false;
  let lastRetentionCleanup = 0;

  const processNextJob = async () => {
    if (isProcessing) return;
    isProcessing = true;

    try {
      await prisma.webhookEvent.updateMany({
        where: { status: "PROCESSING", updatedAt: { lt: new Date(Date.now() - 10 * 60 * 1000) } },
        data: { status: "PENDING", nextAttemptAt: new Date() },
      });

      const jobs = await prisma.$queryRaw<Array<{ id: string; payload: unknown; attempts: number }>>`
        UPDATE "WebhookEvent"
        SET status = 'PROCESSING', attempts = attempts + 1, "updatedAt" = NOW()
        WHERE id = (
          SELECT id
          FROM "WebhookEvent"
          WHERE status = 'PENDING'
            AND ("nextAttemptAt" IS NULL OR "nextAttemptAt" <= NOW())
          ORDER BY "createdAt" ASC
          FOR UPDATE SKIP LOCKED
          LIMIT 1
        )
        RETURNING id, payload, attempts;
      `;

      if (!jobs || jobs.length === 0) return;

      const job = jobs[0];
      console.log(`[QUEUE PROCESSOR] Processing event ${job.id}, attempt ${job.attempts}.`);

      try {
        await processJob(job.id, job.payload);
        await prisma.webhookEvent.update({
          where: { id: job.id },
          data: { status: "COMPLETED", error: null, nextAttemptAt: null },
        });
      } catch (error: unknown) {
        const isFinalAttempt = job.attempts >= MAX_QUEUE_ATTEMPTS;
        const backoffMinutes = Math.min(2 ** (job.attempts - 1), 60);
        const errorMessage = error instanceof Error ? error.message.slice(0, 500) : "Unknown webhook processing error";

        await prisma.webhookEvent.update({
          where: { id: job.id },
          data: {
            status: isFinalAttempt ? "FAILED" : "PENDING",
            error: errorMessage,
            nextAttemptAt: isFinalAttempt ? null : new Date(Date.now() + backoffMinutes * 60 * 1000),
          },
        });
        console.error(`[QUEUE PROCESSOR] Event ${job.id} ${isFinalAttempt ? "failed permanently" : "scheduled for retry"}.`);
      }

      if (Date.now() - lastRetentionCleanup > 24 * 60 * 60 * 1000) {
        lastRetentionCleanup = Date.now();
        await prisma.webhookEvent.deleteMany({
          where: {
            status: "COMPLETED",
            updatedAt: { lt: new Date(Date.now() - COMPLETED_EVENT_RETENTION_DAYS * 24 * 60 * 60 * 1000) },
          },
        });
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      console.error("[QUEUE PROCESSOR] Could not reserve or update a webhook event:", msg);
    } finally {
      isProcessing = false;
    }
  };

  await processNextJob();
  setInterval(() => void processNextJob(), POLL_INTERVAL_MS);
}
