import { prisma, Prisma, type Campaign, type Contact } from "@wappify/db";
import { campaignLimit, parseAudience, renderMessage, serviceWindow } from "@wappify/core";
import { audienceWhere, campaignMessagesThisMonth } from "@wappify/core/server";
import { config } from "../config";
import { errorMessage, log } from "../log";
import { findThread, sendMessage } from "../messaging";
import { startLoop, type Loop } from "./loop";

const BATCH = 20;
const STUCK_AFTER_MS = 10 * 60 * 1000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Turns a due campaign into recipient rows, judged against the audience as it is now. */
async function launch(campaign: Campaign): Promise<void> {
  const audience = parseAudience(campaign.audience);
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.campaign.updateMany({
      where: { id: campaign.id, status: "SCHEDULED" },
      data: { status: "SENDING", startedAt: new Date() },
    });
    if (claimed.count === 0 || !audience) return;
    const contacts = await tx.contact.findMany({
      where: audienceWhere(campaign.orgId, audience),
      select: { id: true },
    });
    await tx.campaignRecipient.createMany({
      data: contacts.map((c) => ({ campaignId: campaign.id, contactId: c.id })),
      skipDuplicates: true,
    });
  });
  log.info("campaigns", `Started ${campaign.id}`);
}

const claimRecipients = (campaignId: string) => prisma.$queryRaw<Array<{ id: string; contactId: string }>>(Prisma.sql`
  UPDATE "CampaignRecipient"
  SET "status" = 'SENDING', "updatedAt" = NOW() AT TIME ZONE 'UTC'
  WHERE "id" IN (
    SELECT "id" FROM "CampaignRecipient"
    WHERE "campaignId" = ${campaignId} AND "status" = 'PENDING'
    LIMIT ${BATCH}
    FOR UPDATE SKIP LOCKED
  )
  RETURNING "id", "contactId"`);

const skipReason = (campaign: Campaign, contact: Contact | null): string | null => {
  if (!contact) return "Contact was deleted";
  if (contact.optedOutAt) return "Opted out";
  if (!campaign.templateSid && !serviceWindow(contact.lastInboundAt).open) {
    return "Outside the 24-hour window, and this campaign has no template";
  }
  return null;
};

/** Returns whether it sent anything, i.e. whether it's worth calling again straight away. */
async function sendBatch(campaign: Campaign & { org: { name: string } }): Promise<boolean> {
  const batch = await claimRecipients(campaign.id);
  if (batch.length === 0) {
    const unfinished = await prisma.campaignRecipient.count({
      where: { campaignId: campaign.id, status: { in: ["PENDING", "SENDING"] } },
    });
    if (unfinished === 0) {
      await prisma.campaign.updateMany({
        where: { id: campaign.id, status: "SENDING" },
        data: { status: "COMPLETED", completedAt: new Date() },
      });
      log.info("campaigns", `Finished ${campaign.id}`);
    }
    return false;
  }

  const [subscription, used] = await Promise.all([
    prisma.subscription.findUnique({ where: { orgId: campaign.orgId } }),
    campaignMessagesThisMonth(campaign.orgId),
  ]);
  const limit = campaignLimit(subscription);
  let remaining = limit === null ? Infinity : limit - used;

  for (const recipient of batch) {
    const finish = (data: Prisma.CampaignRecipientUpdateInput) =>
      prisma.campaignRecipient.update({ where: { id: recipient.id }, data });

    const contact = await prisma.contact.findUnique({ where: { id: recipient.contactId } });
    const reason = skipReason(campaign, contact) ?? (remaining <= 0 ? "Monthly campaign limit reached" : null);
    if (reason) {
      await finish({ status: "SKIPPED", reason });
      continue;
    }

    const started = Date.now();
    try {
      const thread = (await findThread(campaign.orgId, { contactId: recipient.contactId }))!;
      const firstName = contact!.name?.split(/\s+/)[0] || "there";
      const message = await sendMessage(thread, renderMessage(campaign.body, { name: contact!.name, store: campaign.org.name }), {
        origin: "CAMPAIGN",
        templateSid: campaign.templateSid,
        templateVariables: { "1": firstName, "2": campaign.org.name },
      });
      remaining--;
      await finish({ status: "SENT", messageId: message.id, sentAt: new Date() });
      // A receipt that beat the line above had no recipient to update, so catch up with it.
      const { status } = await prisma.message.findUniqueOrThrow({ where: { id: message.id }, select: { status: true } });
      if (status === "DELIVERED" || status === "READ") await finish({ status });
    } catch (error) {
      await finish({ status: "FAILED", reason: errorMessage(error).slice(0, 300) });
    }
    await sleep(Math.max(0, 1000 / config.worker.campaignPerSecond - (Date.now() - started)));
  }
  return true;
}

export function startCampaignWorker(): Loop {
  return startLoop("campaigns", 3000, async () => {
    const due = await prisma.campaign.findMany({
      where: { status: "SCHEDULED", scheduledAt: { lte: new Date() } },
      take: 10,
    });
    for (const campaign of due) await launch(campaign);

    // A crash mid-send leaves these in doubt. Messaging someone twice is worse than missing one.
    await prisma.campaignRecipient.updateMany({
      where: { status: "SENDING", updatedAt: { lt: new Date(Date.now() - STUCK_AFTER_MS) } },
      data: { status: "FAILED", reason: "Interrupted while sending" },
    });

    // One batch each, so a large campaign can't starve the others.
    const sending = await prisma.campaign.findMany({
      where: { status: "SENDING" },
      include: { org: { select: { name: true } } },
      orderBy: { startedAt: "asc" },
    });
    let busy = false;
    for (const campaign of sending) {
      const fresh = await prisma.campaign.findUnique({ where: { id: campaign.id }, select: { status: true } });
      if (fresh?.status === "SENDING" && (await sendBatch(campaign))) busy = true;
    }
    return busy;
  });
}
