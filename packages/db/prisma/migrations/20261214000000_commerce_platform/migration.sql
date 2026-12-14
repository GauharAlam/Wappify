-- CreateEnum
CREATE TYPE "MessageOrigin" AS ENUM ('CUSTOMER', 'ASSISTANT', 'RULE', 'AGENT', 'CAMPAIGN', 'SYSTEM');

-- CreateEnum
CREATE TYPE "MessageStatus" AS ENUM ('QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'SENDING', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RecipientStatus" AS ENUM ('PENDING', 'SENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "Channel" AS ENUM ('TWILIO', 'SIMULATOR');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('RAZORPAY', 'UPI', 'MANUAL');

-- DropIndex
DROP INDEX IF EXISTS "Contact_orgId_idx";

-- DropIndex
-- The number is only where alerts go now, and one person may run two stores.
DROP INDEX IF EXISTS "Organization_whatsappNumber_key";

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "razorpayWebhookSecret" TEXT,
ALTER COLUMN "whatsappNumber" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Contact" ADD COLUMN     "isTest" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lastInboundAt" TIMESTAMP(3),
ADD COLUMN     "optedOutAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "awaitingReply" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "escalatedAt" TIMESTAMP(3),
ADD COLUMN     "escalationReason" TEXT;

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "errorCode" TEXT,
ADD COLUMN     "origin" "MessageOrigin" NOT NULL DEFAULT 'CUSTOMER',
ADD COLUMN     "status" "MessageStatus" NOT NULL DEFAULT 'SENT';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "deliveredAt" TIMESTAMP(3),
ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "paymentClaimedAt" TIMESTAMP(3),
ADD COLUMN     "paymentMethod" "PaymentMethod",
ADD COLUMN     "paymentReference" TEXT,
ADD COLUMN     "paymentUrl" TEXT,
ADD COLUMN     "shippedAt" TIMESTAMP(3),
ADD COLUMN     "trackingUrl" TEXT;

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "requestedTier" "PlanTier";

-- AlterTable
ALTER TABLE "WebhookEvent" ADD COLUMN     "channel" "Channel" NOT NULL DEFAULT 'TWILIO',
ADD COLUMN     "partitionKey" TEXT;

-- CreateTable
CREATE TABLE "Image" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Image_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "createdById" TEXT,
    "name" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "templateSid" TEXT,
    "audience" JSONB NOT NULL,
    "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "scheduledAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignRecipient" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "status" "RecipientStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT,
    "messageId" TEXT,
    "sentAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampaignRecipient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChannelRoute" (
    "waId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChannelRoute_pkey" PRIMARY KEY ("waId")
);

-- CreateIndex
CREATE INDEX "Campaign_orgId_createdAt_idx" ON "Campaign"("orgId", "createdAt");

-- CreateIndex
CREATE INDEX "Campaign_status_scheduledAt_idx" ON "Campaign"("status", "scheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignRecipient_messageId_key" ON "CampaignRecipient"("messageId");

-- CreateIndex
CREATE INDEX "CampaignRecipient_campaignId_status_idx" ON "CampaignRecipient"("campaignId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignRecipient_campaignId_contactId_key" ON "CampaignRecipient"("campaignId", "contactId");

-- CreateIndex
CREATE INDEX "ChannelRoute_orgId_idx" ON "ChannelRoute"("orgId");

-- CreateIndex
CREATE INDEX "Contact_orgId_isTest_lastInboundAt_idx" ON "Contact"("orgId", "isTest", "lastInboundAt");

-- CreateIndex
CREATE INDEX "Conversation_orgId_updatedAt_idx" ON "Conversation"("orgId", "updatedAt");

-- Nothing stopped a redelivered message being saved twice before. Keep every row, but only the first
-- keeps the WhatsApp id, so the unique index below can be built.
UPDATE "Message" m SET "whatsappMessageId" = NULL
FROM (
  SELECT "id", row_number() OVER (PARTITION BY "orgId", "whatsappMessageId" ORDER BY "createdAt", "id") AS copy
  FROM "Message"
  WHERE "whatsappMessageId" IS NOT NULL
) d
WHERE d."id" = m."id" AND d.copy > 1;

-- CreateIndex
CREATE UNIQUE INDEX "Message_orgId_whatsappMessageId_key" ON "Message"("orgId", "whatsappMessageId");

-- CreateIndex
CREATE INDEX "Product_orgId_isActive_createdAt_idx" ON "Product"("orgId", "isActive", "createdAt");

-- CreateIndex
CREATE INDEX "Order_orgId_createdAt_idx" ON "Order"("orgId", "createdAt");

-- CreateIndex
CREATE INDEX "Order_orgId_status_idx" ON "Order"("orgId", "status");

-- CreateIndex
CREATE INDEX "Order_contactId_idx" ON "Order"("contactId");

-- CreateIndex
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");

-- CreateIndex
CREATE INDEX "OrderItem_productId_idx" ON "OrderItem"("productId");

-- CreateIndex
CREATE INDEX "WebhookEvent_partitionKey_status_idx" ON "WebhookEvent"("partitionKey", "status");

-- CreateIndex
CREATE INDEX "Image_orgId_idx" ON "Image"("orgId");

-- AddForeignKey
ALTER TABLE "Image" ADD CONSTRAINT "Image_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "OrgMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignRecipient" ADD CONSTRAINT "CampaignRecipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignRecipient" ADD CONSTRAINT "CampaignRecipient_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChannelRoute" ADD CONSTRAINT "ChannelRoute_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ─────────────────────────────────────────────
-- Backfill
-- ─────────────────────────────────────────────

-- Older rows only distinguished people from "not people", so bot replies become ASSISTANT.
UPDATE "Message" SET "origin" = CASE
  WHEN "senderMemberId" IS NOT NULL THEN 'AGENT'::"MessageOrigin"
  ELSE 'ASSISTANT'::"MessageOrigin"
END
WHERE "direction" = 'OUTBOUND';

UPDATE "Contact" c SET "lastInboundAt" = m."last"
FROM (
  SELECT cv."contactId", MAX(msg."createdAt") AS "last"
  FROM "Message" msg
  JOIN "Conversation" cv ON cv."id" = msg."conversationId"
  WHERE msg."direction" = 'INBOUND'
  GROUP BY cv."contactId"
) m
WHERE m."contactId" = c."id";

-- A customer is still waiting if they wrote last.
UPDATE "Conversation" c SET "awaitingReply" = true
FROM (
  SELECT DISTINCT ON ("conversationId") "conversationId", "direction"
  FROM "Message"
  ORDER BY "conversationId", "createdAt" DESC
) last
WHERE last."conversationId" = c."id" AND last."direction" = 'INBOUND';

-- Revenue used to be reported by creation date; keep historic charts unchanged.
UPDATE "Order" SET "paidAt" = "createdAt" WHERE "status" IN ('PAID', 'SHIPPED', 'DELIVERED');

UPDATE "Order" SET "paymentMethod" = 'RAZORPAY' WHERE "razorpayOrderId" IS NOT NULL;

-- Replaces the Redis "route:<number>" keys.
INSERT INTO "ChannelRoute" ("waId", "orgId", "updatedAt")
SELECT DISTINCT ON (c."waId") c."waId", c."orgId", c."updatedAt"
FROM "Contact" c
WHERE c."lastInboundAt" IS NOT NULL
ORDER BY c."waId", c."lastInboundAt" DESC
ON CONFLICT ("waId") DO NOTHING;

-- "Skip onboarding" used to invent a phone number because the column was required.
UPDATE "Organization" SET "whatsappNumber" = NULL
WHERE "whatsappConnected" = false AND "whatsappNumber" ~ '^91000000[0-9]{4}$';
