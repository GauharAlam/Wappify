import { prisma, Prisma, type Channel } from "@wappify/db";
import { normalisePhone, parseStoreCode } from "@wappify/core";
import { finishNumberCheck, isNumberCheck } from "@wappify/core/server";
import { config } from "../config";
import { errorMessage, log } from "../log";
import { sendDirect } from "../messaging";
import { handleInbound } from "../router";
import { startLoop, type Loop } from "./loop";

/** Seconds to wait before attempt 2, 3, 4… A customer is waiting, so start fast. */
const BACKOFF_SECONDS = [5, 30, 120, 600];
const STUCK_AFTER_MS = 10 * 60 * 1000;

/** What our own queue stores. Twilio posts these names; the simulator fills the same shape. */
export interface InboundPayload {
  From: string;
  Body?: string;
  MessageSid?: string;
  ProfileName?: string;
  NumMedia?: string;
  MediaUrl0?: string;
  MediaContentType0?: string;
  /** Simulator only: the store is already known. */
  OrgId?: string;
}

interface Job {
  id: string;
  payload: InboundPayload;
  channel: Channel;
  attempts: number;
}

/**
 * Claims up to `limit` jobs. A customer's messages are handled strictly one at a time and in
 * order, while different customers run in parallel. Safe with several worker processes.
 */
const claim = (limit: number) => prisma.$queryRaw<Job[]>(Prisma.sql`
  UPDATE "WebhookEvent"
  SET "status" = 'PROCESSING', "attempts" = "attempts" + 1, "updatedAt" = NOW() AT TIME ZONE 'UTC'
  WHERE "id" IN (
    SELECT e."id"
    FROM "WebhookEvent" e
    WHERE e."status" = 'PENDING'
      AND (e."nextAttemptAt" IS NULL OR e."nextAttemptAt" <= NOW() AT TIME ZONE 'UTC')
      AND NOT EXISTS (
        SELECT 1 FROM "WebhookEvent" o
        WHERE o."partitionKey" = e."partitionKey" AND o."id" <> e."id"
          AND (
            o."status" = 'PROCESSING'
            OR (
              o."status" = 'PENDING'
              AND (o."nextAttemptAt" IS NULL OR o."nextAttemptAt" <= NOW() AT TIME ZONE 'UTC')
              AND (o."createdAt", o."id") < (e."createdAt", e."id")
            )
          )
      )
    ORDER BY e."createdAt"
    LIMIT ${limit}
    FOR UPDATE OF e SKIP LOCKED
  )
  RETURNING "id", "payload", "channel", "attempts"`);

async function rememberStore(waId: string, orgId: string): Promise<void> {
  await prisma.channelRoute.upsert({ where: { waId }, update: { orgId }, create: { waId, orgId } });
}

/** All stores share one WhatsApp number, so work out which one this customer is talking to. */
async function resolveStore(waId: string, text: string): Promise<{ orgId: string; openedStoreLink: boolean } | null> {
  const code = parseStoreCode(text);
  if (code) {
    const org = await prisma.organization.findFirst({
      where: { storeCode: { equals: code, mode: "insensitive" } },
      select: { id: true },
    });
    if (org) {
      await rememberStore(waId, org.id);
      return { orgId: org.id, openedStoreLink: true };
    }
  }

  const route = await prisma.channelRoute.findUnique({ where: { waId } });
  if (route) return { orgId: route.orgId, openedStoreLink: false };

  // A single-store installation doesn't need store links at all.
  const orgs = await prisma.organization.findMany({ select: { id: true }, take: 2 });
  if (orgs.length === 1) {
    await rememberStore(waId, orgs[0].id);
    return { orgId: orgs[0].id, openedStoreLink: false };
  }
  return null;
}

async function processJob(job: Job): Promise<void> {
  const { payload } = job;
  const text = payload.Body ?? "";
  const simulated = job.channel === "SIMULATOR";
  const waId = simulated ? payload.From : normalisePhone(payload.From);
  if (!waId) return;

  if (!simulated && isNumberCheck(text)) {
    const storeName = await finishNumberCheck(text, waId);
    const answer = storeName
      ? `Done! You'll get a message here when a customer of *${storeName}* needs you.`
      : "That code has expired. Please get a new one from your Wappify settings.";
    // The check itself is finished, so a reply that fails mustn't make the job run again.
    await sendDirect(waId, answer).catch((error) => log.warn("inbound", "Could not confirm a number check", error));
    return;
  }

  const store = simulated ? { orgId: payload.OrgId!, openedStoreLink: false } : await resolveStore(waId, text);
  if (!store) {
    log.warn("inbound", "Message from a customer with no store");
    await sendDirect(waId, "Hi! To start, please open the WhatsApp link shared by the shop you want to message.");
    return;
  }

  await handleInbound({
    ...store,
    waId,
    providerId: payload.MessageSid ?? null,
    name: payload.ProfileName,
    text,
    media:
      Number(payload.NumMedia ?? 0) > 0 && payload.MediaUrl0
        ? { url: payload.MediaUrl0, contentType: payload.MediaContentType0 ?? "application/octet-stream" }
        : null,
    isTest: simulated,
    isRetry: job.attempts > 1,
  });
}

async function runJob(job: Job): Promise<void> {
  try {
    await processJob(job);
    await prisma.webhookEvent.update({
      where: { id: job.id },
      data: { status: "COMPLETED", error: null, nextAttemptAt: null },
    });
  } catch (error) {
    const giveUp = job.attempts >= config.worker.maxAttempts;
    const delay = BACKOFF_SECONDS[Math.min(job.attempts, BACKOFF_SECONDS.length) - 1];
    log.error("inbound", `Job ${job.id} ${giveUp ? "failed for good" : `retrying in ${delay}s`}`, error);
    await prisma.webhookEvent.update({
      where: { id: job.id },
      data: {
        status: giveUp ? "FAILED" : "PENDING",
        error: errorMessage(error).slice(0, 500),
        nextAttemptAt: giveUp ? null : new Date(Date.now() + delay * 1000),
      },
    });
  }
}

async function housekeeping(): Promise<void> {
  await prisma.webhookEvent.updateMany({
    where: { status: "PROCESSING", updatedAt: { lt: new Date(Date.now() - STUCK_AFTER_MS) } },
    data: { status: "PENDING", nextAttemptAt: null },
  });
  await prisma.webhookEvent.deleteMany({
    where: {
      status: "COMPLETED",
      updatedAt: { lt: new Date(Date.now() - config.worker.retentionDays * 24 * 60 * 60 * 1000) },
    },
  });
}

export function startInboundWorker(): Loop {
  const active = new Set<Promise<void>>();
  let lastHousekeeping = 0;

  const loop = startLoop("inbound", config.worker.pollMs, async () => {
    if (Date.now() - lastHousekeeping > 60_000) {
      lastHousekeeping = Date.now();
      await housekeeping();
    }
    const free = config.worker.concurrency - active.size;
    if (free <= 0) return false;

    for (const job of await claim(free)) {
      const running = runJob(job)
        .catch((error) => log.error("inbound", `Could not record the outcome of job ${job.id}`, error))
        .finally(() => {
          active.delete(running);
          // Frees a slot, and may unblock this customer's next message.
          loop.wake();
        });
      active.add(running);
    }
    return false;
  });

  return {
    wake: loop.wake,
    async stop() {
      await loop.stop();
      await Promise.all(active);
    },
  };
}

export async function enqueueInbound(payload: InboundPayload, channel: Channel = "TWILIO"): Promise<void> {
  const data = {
    payload: payload as unknown as Prisma.InputJsonValue,
    channel,
    partitionKey: payload.From,
  };
  if (!payload.MessageSid) {
    await prisma.webhookEvent.create({ data });
    return;
  }
  // Twilio retries deliver the same MessageSid; keep the first.
  await prisma.webhookEvent.upsert({
    where: { externalEventId: payload.MessageSid },
    update: {},
    create: { ...data, externalEventId: payload.MessageSid },
  });
}
