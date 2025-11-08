/*
  Warnings:

  - You are about to drop the column `geniId` on the `chatbot_customizations` table. All the data in the column will be lost.
  - You are about to drop the column `genieId` on the `prompts` table. All the data in the column will be lost.
  - You are about to drop the `chat_messages` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `scraped_pages` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `stylings` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[customizationId]` on the table `genies` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `customizationId` to the `genies` table without a default value. This is not possible if the table is not empty.
  - Added the required column `promptId` to the `genies` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ConversationSource" AS ENUM ('CHATBOT', 'INSTAGRAM', 'WHATSAPP', 'MAIL');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PENDING', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED', 'TRIAL');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "IntegrationProvider" AS ENUM ('GOOGLE_CALENDAR', 'WHATSAPP', 'INSTAGRAM', 'SLACK', 'CUSTOM');

-- DropForeignKey
ALTER TABLE "chat_messages" DROP CONSTRAINT "chat_messages_genieId_fkey";

-- DropForeignKey
ALTER TABLE "prompts" DROP CONSTRAINT "prompts_genieId_fkey";

-- DropForeignKey
ALTER TABLE "qualities" DROP CONSTRAINT "qualities_promptId_fkey";

-- DropForeignKey
ALTER TABLE "scraped_pages" DROP CONSTRAINT "scraped_pages_genieId_fkey";

-- DropForeignKey
ALTER TABLE "stylings" DROP CONSTRAINT "stylings_genieId_fkey";

-- DropIndex
DROP INDEX "chatbot_customizations_geniId_key";

-- DropIndex
DROP INDEX "genies_websiteId_key";

-- AlterTable
ALTER TABLE "chatbot_customizations" DROP COLUMN "geniId";

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "source" "ConversationSource" NOT NULL DEFAULT 'CHATBOT',
ADD COLUMN     "whatsappAccountId" TEXT;

-- AlterTable
ALTER TABLE "genies" ADD COLUMN     "customizationId" TEXT NOT NULL,
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "deletedBy" TEXT,
ADD COLUMN     "isDeleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "promptId" TEXT NOT NULL,
ALTER COLUMN "status" SET DEFAULT 'inactive';

-- AlterTable
ALTER TABLE "prompts" DROP COLUMN "genieId";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "isAuthenticated" BOOLEAN NOT NULL DEFAULT false;

-- DropTable
DROP TABLE "chat_messages";

-- DropTable
DROP TABLE "scraped_pages";

-- DropTable
DROP TABLE "stylings";

-- CreateTable
CREATE TABLE "mail_conversations" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "genieId" TEXT NOT NULL,
    "fromAddr" TEXT NOT NULL,
    "toAddr" TEXT NOT NULL,
    "subject" TEXT,
    "snippet" TEXT,
    "source" TEXT NOT NULL DEFAULT 'MAIL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mail_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_messages" (
    "id" TEXT NOT NULL,
    "mailConversationId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "subject" TEXT,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mail_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppMessageConfig" (
    "id" TEXT NOT NULL,
    "whatsappAccountId" TEXT NOT NULL,
    "whatsappMessageId" TEXT NOT NULL,
    "whatsappFrom" TEXT,
    "whatsappTo" TEXT,
    "whatsappMessageType" TEXT,
    "whatsappTimestamp" TIMESTAMP(3),
    "whatsappDeliveryStatus" TEXT,
    "messageId" TEXT NOT NULL,

    CONSTRAINT "WhatsAppMessageConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" TEXT NOT NULL,
    "genieId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "etag" TEXT,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discovered_urls" (
    "id" TEXT NOT NULL,
    "genieId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "isUseful" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "discovered_urls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing_plans" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "interval" TEXT NOT NULL DEFAULT 'monthly',
    "maxApps" INTEGER NOT NULL,
    "appType" TEXT NOT NULL,
    "maxPages" INTEGER NOT NULL,
    "hasShopify" BOOLEAN NOT NULL DEFAULT false,
    "retrainAllowed" BOOLEAN NOT NULL DEFAULT true,
    "freeChats" INTEGER,
    "hasAnalytics" BOOLEAN NOT NULL DEFAULT false,
    "hasLeads" BOOLEAN NOT NULL DEFAULT false,
    "unlimitedChat" BOOLEAN NOT NULL DEFAULT false,
    "discountPercentage" INTEGER,
    "razorpayPlanId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pricing_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'PENDING',
    "razorpaySubscriptionId" TEXT,
    "razorpayCustomerId" TEXT,
    "currentPeriodStart" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "canceledAt" TIMESTAMP(3),
    "trialStart" TIMESTAMP(3),
    "trialEnd" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "razorpayPaymentId" TEXT,
    "razorpayOrderId" TEXT,
    "razorpaySignature" TEXT,
    "paymentMethod" TEXT,
    "description" TEXT,
    "receiptUrl" TEXT,
    "paidAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "genie_collaborations" (
    "id" TEXT NOT NULL,
    "genieId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'collaborator',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "genie_collaborations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integrations" (
    "id" TEXT NOT NULL,
    "genieId" TEXT NOT NULL,
    "provider" "IntegrationProvider" NOT NULL,
    "name" TEXT,
    "providerAccountId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "settings" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "integrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "google_calendar_integrations" (
    "id" TEXT NOT NULL,
    "genieId" TEXT NOT NULL,
    "integrationId" TEXT,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT,
    "tokenType" TEXT,
    "expiryDate" TIMESTAMP(3),
    "scope" TEXT,
    "clientId" TEXT,
    "clientSecret" TEXT,
    "redirectUri" TEXT,
    "calendarId" TEXT NOT NULL DEFAULT 'primary',
    "calendarName" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "autoSync" BOOLEAN NOT NULL DEFAULT true,
    "tokenRevoked" BOOLEAN NOT NULL DEFAULT false,
    "defaultDuration" INTEGER NOT NULL DEFAULT 30,
    "bufferTime" INTEGER NOT NULL DEFAULT 0,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "google_calendar_integrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_accounts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "businessAccountId" TEXT NOT NULL,
    "phoneNumberId" TEXT NOT NULL,
    "genieId" TEXT,
    "phoneNumber" TEXT,
    "verifiedName" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mail_conversations_threadId_key" ON "mail_conversations"("threadId");

-- CreateIndex
CREATE INDEX "mail_conversations_genieId_idx" ON "mail_conversations"("genieId");

-- CreateIndex
CREATE INDEX "mail_messages_mailConversationId_idx" ON "mail_messages"("mailConversationId");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppMessageConfig_messageId_key" ON "WhatsAppMessageConfig"("messageId");

-- CreateIndex
CREATE INDEX "WhatsAppMessageConfig_whatsappMessageId_idx" ON "WhatsAppMessageConfig"("whatsappMessageId");

-- CreateIndex
CREATE INDEX "WhatsAppMessageConfig_whatsappAccountId_idx" ON "WhatsAppMessageConfig"("whatsappAccountId");

-- CreateIndex
CREATE INDEX "documents_genieId_idx" ON "documents"("genieId");

-- CreateIndex
CREATE UNIQUE INDEX "discovered_urls_genieId_url_key" ON "discovered_urls"("genieId", "url");

-- CreateIndex
CREATE UNIQUE INDEX "pricing_plans_name_key" ON "pricing_plans"("name");

-- CreateIndex
CREATE UNIQUE INDEX "pricing_plans_razorpayPlanId_key" ON "pricing_plans"("razorpayPlanId");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_razorpaySubscriptionId_key" ON "subscriptions"("razorpaySubscriptionId");

-- CreateIndex
CREATE INDEX "subscriptions_userId_idx" ON "subscriptions"("userId");

-- CreateIndex
CREATE INDEX "subscriptions_status_idx" ON "subscriptions"("status");

-- CreateIndex
CREATE UNIQUE INDEX "payments_razorpayPaymentId_key" ON "payments"("razorpayPaymentId");

-- CreateIndex
CREATE INDEX "payments_userId_idx" ON "payments"("userId");

-- CreateIndex
CREATE INDEX "payments_status_idx" ON "payments"("status");

-- CreateIndex
CREATE INDEX "genie_collaborations_userId_idx" ON "genie_collaborations"("userId");

-- CreateIndex
CREATE INDEX "genie_collaborations_genieId_idx" ON "genie_collaborations"("genieId");

-- CreateIndex
CREATE UNIQUE INDEX "genie_collaborations_genieId_userId_key" ON "genie_collaborations"("genieId", "userId");

-- CreateIndex
CREATE INDEX "integrations_genieId_idx" ON "integrations"("genieId");

-- CreateIndex
CREATE INDEX "integrations_provider_idx" ON "integrations"("provider");

-- CreateIndex
CREATE UNIQUE INDEX "integrations_genieId_provider_key" ON "integrations"("genieId", "provider");

-- CreateIndex
CREATE INDEX "google_calendar_integrations_genieId_idx" ON "google_calendar_integrations"("genieId");

-- CreateIndex
CREATE INDEX "google_calendar_integrations_integrationId_idx" ON "google_calendar_integrations"("integrationId");

-- CreateIndex
CREATE UNIQUE INDEX "google_calendar_integrations_genieId_key" ON "google_calendar_integrations"("genieId");

-- CreateIndex
CREATE UNIQUE INDEX "google_calendar_integrations_integrationId_key" ON "google_calendar_integrations"("integrationId");

-- CreateIndex
CREATE INDEX "whatsapp_accounts_userId_idx" ON "whatsapp_accounts"("userId");

-- CreateIndex
CREATE INDEX "whatsapp_accounts_phoneNumberId_idx" ON "whatsapp_accounts"("phoneNumberId");

-- CreateIndex
CREATE INDEX "whatsapp_accounts_businessAccountId_idx" ON "whatsapp_accounts"("businessAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_accounts_genieId_key" ON "whatsapp_accounts"("genieId");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_accounts_userId_businessAccountId_key" ON "whatsapp_accounts"("userId", "businessAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "genies_customizationId_key" ON "genies"("customizationId");

-- CreateIndex
CREATE INDEX "genies_promptId_idx" ON "genies"("promptId");

-- AddForeignKey
ALTER TABLE "genies" ADD CONSTRAINT "genies_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "genies" ADD CONSTRAINT "genies_deletedBy_fkey" FOREIGN KEY ("deletedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "genies" ADD CONSTRAINT "genies_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "prompts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "genies" ADD CONSTRAINT "genies_customizationId_fkey" FOREIGN KEY ("customizationId") REFERENCES "chatbot_customizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_whatsappAccountId_fkey" FOREIGN KEY ("whatsappAccountId") REFERENCES "whatsapp_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_conversations" ADD CONSTRAINT "mail_conversations_genieId_fkey" FOREIGN KEY ("genieId") REFERENCES "genies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_mailConversationId_fkey" FOREIGN KEY ("mailConversationId") REFERENCES "mail_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppMessageConfig" ADD CONSTRAINT "WhatsAppMessageConfig_whatsappAccountId_fkey" FOREIGN KEY ("whatsappAccountId") REFERENCES "whatsapp_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppMessageConfig" ADD CONSTRAINT "WhatsAppMessageConfig_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "messages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_genieId_fkey" FOREIGN KEY ("genieId") REFERENCES "genies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qualities" ADD CONSTRAINT "qualities_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "prompts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discovered_urls" ADD CONSTRAINT "discovered_urls_genieId_fkey" FOREIGN KEY ("genieId") REFERENCES "genies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_planId_fkey" FOREIGN KEY ("planId") REFERENCES "pricing_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "genie_collaborations" ADD CONSTRAINT "genie_collaborations_genieId_fkey" FOREIGN KEY ("genieId") REFERENCES "genies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "genie_collaborations" ADD CONSTRAINT "genie_collaborations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integrations" ADD CONSTRAINT "integrations_genieId_fkey" FOREIGN KEY ("genieId") REFERENCES "genies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "google_calendar_integrations" ADD CONSTRAINT "google_calendar_integrations_genieId_fkey" FOREIGN KEY ("genieId") REFERENCES "genies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "google_calendar_integrations" ADD CONSTRAINT "google_calendar_integrations_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "integrations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_accounts" ADD CONSTRAINT "whatsapp_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_accounts" ADD CONSTRAINT "whatsapp_accounts_genieId_fkey" FOREIGN KEY ("genieId") REFERENCES "genies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
