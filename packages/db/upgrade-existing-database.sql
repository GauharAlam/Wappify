-- Upgrades a Wappify database made before December 2026. Paste all of it into Supabase's SQL Editor and
-- press Run once. It either finishes completely or changes nothing.
--
-- It first copies every table into a separate schema called "before_upgrade", adds the new tables and
-- columns, then records the migrations so `npm run db:deploy` knows they're done.
-- It does the same as `npm run db:baseline` and `npm run db:deploy`, for when you can't run those.

BEGIN;
SET LOCAL search_path TO public;

-- ── Stop if this isn't the database we expect ────────────────
DO $$
DECLARE missing text;
BEGIN
  IF to_regclass('public."Organization"') IS NULL THEN
    RAISE EXCEPTION 'This database has no Wappify tables. Check that you opened the right Supabase project.';
  END IF;
  IF to_regclass('public."Campaign"') IS NOT NULL THEN
    RAISE EXCEPTION 'This database is already upgraded. There is nothing to do.';
  END IF;
  SELECT string_agg(e.t || '.' || e.c, ', ') INTO missing
  FROM (VALUES ('Account','id'), ('Account','userId'), ('Account','type'), ('Account','provider'), ('Account','providerAccountId'), ('Account','refresh_token'), ('Account','access_token'), ('Account','expires_at'), ('Account','token_type'), ('Account','scope'), ('Account','id_token'), ('Account','session_state'), ('AuditLog','id'), ('AuditLog','orgId'), ('AuditLog','userId'), ('AuditLog','action'), ('AuditLog','entity'), ('AuditLog','entityId'), ('AuditLog','metadata'), ('AuditLog','ipAddress'), ('AuditLog','createdAt'), ('AutomationRule','id'), ('AutomationRule','orgId'), ('AutomationRule','name'), ('AutomationRule','isActive'), ('AutomationRule','priority'), ('AutomationRule','trigger'), ('AutomationRule','keywords'), ('AutomationRule','matchMode'), ('AutomationRule','action'), ('AutomationRule','responseText'), ('AutomationRule','tagId'), ('AutomationRule','source'), ('AutomationRule','templateId'), ('AutomationRule','createdAt'), ('AutomationRule','updatedAt'), ('Cart','id'), ('Cart','orgId'), ('Cart','contactId'), ('Cart','createdAt'), ('Cart','updatedAt'), ('CartItem','id'), ('CartItem','cartId'), ('CartItem','productId'), ('CartItem','quantity'), ('Contact','id'), ('Contact','orgId'), ('Contact','waId'), ('Contact','name'), ('Contact','email'), ('Contact','phone'), ('Contact','notes'), ('Contact','createdAt'), ('Contact','updatedAt'), ('Conversation','id'), ('Conversation','orgId'), ('Conversation','contactId'), ('Conversation','status'), ('Conversation','assignedToId'), ('Conversation','lastMessageAt'), ('Conversation','lastMessagePreview'), ('Conversation','unreadCount'), ('Conversation','isEscalated'), ('Conversation','createdAt'), ('Conversation','updatedAt'), ('ConversationTag','conversationId'), ('ConversationTag','tagId'), ('ConversationTag','createdAt'), ('Message','id'), ('Message','orgId'), ('Message','conversationId'), ('Message','direction'), ('Message','content'), ('Message','type'), ('Message','mediaUrl'), ('Message','senderMemberId'), ('Message','whatsappMessageId'), ('Message','createdAt'), ('Order','id'), ('Order','orgId'), ('Order','contactId'), ('Order','status'), ('Order','totalAmount'), ('Order','razorpayOrderId'), ('Order','razorpayPaymentId'), ('Order','createdAt'), ('Order','updatedAt'), ('OrderItem','id'), ('OrderItem','orderId'), ('OrderItem','productId'), ('OrderItem','quantity'), ('OrderItem','priceAtTime'), ('OrgMember','id'), ('OrgMember','orgId'), ('OrgMember','userId'), ('OrgMember','email'), ('OrgMember','role'), ('OrgMember','isActive'), ('OrgMember','invitedAt'), ('OrgMember','joinedAt'), ('OrgMember','createdAt'), ('OrgMember','updatedAt'), ('Organization','id'), ('Organization','name'), ('Organization','slug'), ('Organization','whatsappNumber'), ('Organization','storeCode'), ('Organization','whatsappConnected'), ('Organization','razorpayKeyId'), ('Organization','razorpayKeySecret'), ('Organization','upiId'), ('Organization','aiContext'), ('Organization','timezone'), ('Organization','logoUrl'), ('Organization','businessHoursSchedule'), ('Organization','onboardingCompleted'), ('Organization','selectedTemplate'), ('Organization','geminiTokensUsed'), ('Organization','messagesSent'), ('Organization','createdAt'), ('Organization','updatedAt'), ('Organization','twilioAccountSid'), ('Organization','twilioAuthToken'), ('PlatformSettings','id'), ('PlatformSettings','adminUpiId'), ('PlatformSettings','updatedAt'), ('Product','id'), ('Product','orgId'), ('Product','name'), ('Product','description'), ('Product','price'), ('Product','currency'), ('Product','imageUrl'), ('Product','stock'), ('Product','isActive'), ('Product','createdAt'), ('Product','updatedAt'), ('Session','id'), ('Session','sessionToken'), ('Session','userId'), ('Session','expires'), ('Subscription','id'), ('Subscription','orgId'), ('Subscription','planTier'), ('Subscription','status'), ('Subscription','paymentMethod'), ('Subscription','upiTransactionRef'), ('Subscription','razorpaySubscriptionId'), ('Subscription','razorpayPlanId'), ('Subscription','razorpayCustomerId'), ('Subscription','currentPeriodStart'), ('Subscription','currentPeriodEnd'), ('Subscription','trialEndsAt'), ('Subscription','cancelledAt'), ('Subscription','createdAt'), ('Subscription','updatedAt'), ('Tag','id'), ('Tag','orgId'), ('Tag','name'), ('Tag','color'), ('Tag','createdAt'), ('User','id'), ('User','name'), ('User','email'), ('User','emailVerified'), ('User','image'), ('User','password'), ('User','role'), ('User','createdAt'), ('User','updatedAt'), ('VerificationToken','identifier'), ('VerificationToken','token'), ('VerificationToken','expires'), ('WebhookEvent','id'), ('WebhookEvent','payload'), ('WebhookEvent','status'), ('WebhookEvent','error'), ('WebhookEvent','createdAt'), ('WebhookEvent','updatedAt')) AS e(t, c)
  WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns k WHERE k.table_schema = 'public' AND k.table_name = e.t AND k.column_name = e.c);
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'This database is older than expected, so nothing was changed. Missing: %', missing;
  END IF;
END $$;

-- ── Copy everything first ────────────────────────────────────
CREATE SCHEMA before_upgrade;
CREATE TABLE before_upgrade."Account" AS TABLE public."Account";
CREATE TABLE before_upgrade."AuditLog" AS TABLE public."AuditLog";
CREATE TABLE before_upgrade."AutomationRule" AS TABLE public."AutomationRule";
CREATE TABLE before_upgrade."Cart" AS TABLE public."Cart";
CREATE TABLE before_upgrade."CartItem" AS TABLE public."CartItem";
CREATE TABLE before_upgrade."Contact" AS TABLE public."Contact";
CREATE TABLE before_upgrade."Conversation" AS TABLE public."Conversation";
CREATE TABLE before_upgrade."ConversationTag" AS TABLE public."ConversationTag";
CREATE TABLE before_upgrade."Message" AS TABLE public."Message";
CREATE TABLE before_upgrade."Order" AS TABLE public."Order";
CREATE TABLE before_upgrade."OrderItem" AS TABLE public."OrderItem";
CREATE TABLE before_upgrade."OrgMember" AS TABLE public."OrgMember";
CREATE TABLE before_upgrade."Organization" AS TABLE public."Organization";
CREATE TABLE before_upgrade."PlatformSettings" AS TABLE public."PlatformSettings";
CREATE TABLE before_upgrade."Product" AS TABLE public."Product";
CREATE TABLE before_upgrade."Session" AS TABLE public."Session";
CREATE TABLE before_upgrade."Subscription" AS TABLE public."Subscription";
CREATE TABLE before_upgrade."Tag" AS TABLE public."Tag";
CREATE TABLE before_upgrade."User" AS TABLE public."User";
CREATE TABLE before_upgrade."VerificationToken" AS TABLE public."VerificationToken";
CREATE TABLE before_upgrade."WebhookEvent" AS TABLE public."WebhookEvent";

-- ── 20260804000000_webhook_reliability ────────────────
-- Adds idempotency and retry state to the existing webhook queue.
-- This migration is intentionally idempotent for databases previously created with prisma db push.

ALTER TABLE "WebhookEvent"
  ADD COLUMN IF NOT EXISTS "externalEventId" TEXT,
  ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "nextAttemptAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "WebhookEvent_externalEventId_key"
  ON "WebhookEvent"("externalEventId");

CREATE INDEX IF NOT EXISTS "WebhookEvent_status_nextAttemptAt_createdAt_idx"
  ON "WebhookEvent"("status", "nextAttemptAt", "createdAt");

-- ── 20261214000000_commerce_platform ─────────────────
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

-- ── Record what has been done ────────────────────────────────
CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
  "id" VARCHAR(36) PRIMARY KEY NOT NULL,
  "checksum" VARCHAR(64) NOT NULL,
  "finished_at" TIMESTAMPTZ,
  "migration_name" VARCHAR(255) NOT NULL,
  "logs" TEXT,
  "rolled_back_at" TIMESTAMPTZ,
  "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "applied_steps_count" INTEGER NOT NULL DEFAULT 0
);
DELETE FROM "_prisma_migrations" WHERE "finished_at" IS NULL;
INSERT INTO "_prisma_migrations" ("id", "checksum", "finished_at", "migration_name", "applied_steps_count")
SELECT gen_random_uuid()::text, m.checksum, now(), m.name, 1
FROM (VALUES
  ('20260101000000_baseline', 'd0e7d96c55a415000d476dab3ca5091eeed55fa306c9c5a880d13eaa37422b2e'),
  ('20260804000000_webhook_reliability', 'f2ba8a0b30e732588bf9f729f9309f52825357e988f2c286e90cb7bdffc89a66'),
  ('20261214000000_commerce_platform', 'b1c14879929242d066a20b00bfe0ff9689898fb6b58fdf6a87e3df6263d970bf')
) AS m(name, checksum)
WHERE NOT EXISTS (SELECT 1 FROM "_prisma_migrations" p WHERE p."migration_name" = m.name AND p."rolled_back_at" IS NULL);

COMMIT;

SELECT 'Upgrade finished' AS result, (SELECT count(*) FROM public."Organization") AS stores, (SELECT count(*) FROM public."Order") AS orders, (SELECT count(*) FROM public."Message") AS messages;
