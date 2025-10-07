/*
  Warnings:

  - Added the required column `geniId` to the `conversations` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "geniId" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "chatbot_customizations" (
    "id" TEXT NOT NULL,
    "geniId" TEXT NOT NULL,
    "headerBg" TEXT NOT NULL DEFAULT 'bg-blue-900',
    "headerText" TEXT NOT NULL DEFAULT 'text-white',
    "botName" TEXT NOT NULL DEFAULT 'AI Assistant',
    "botStatus" TEXT NOT NULL DEFAULT 'Always online',
    "botBubbleBg" TEXT NOT NULL DEFAULT 'bg-blue-50',
    "botBubbleText" TEXT NOT NULL DEFAULT 'text-blue-900',
    "userBubbleBg" TEXT NOT NULL DEFAULT 'bg-gradient-to-br from-green-500 to-green-700',
    "userBubbleText" TEXT NOT NULL DEFAULT 'text-white',
    "bgFrom" TEXT NOT NULL DEFAULT 'from-blue-50',
    "bgTo" TEXT NOT NULL DEFAULT 'to-purple-50',
    "fontSize" TEXT NOT NULL DEFAULT 'text-base',
    "fontFamily" TEXT NOT NULL DEFAULT 'font-sans',
    "botAvatar" TEXT NOT NULL DEFAULT 'from-blue-500 to-cyan-500',
    "userAvatar" TEXT NOT NULL DEFAULT 'from-green-600 to-emerald-600',
    "inputBg" TEXT NOT NULL DEFAULT 'bg-white',
    "inputBorder" TEXT NOT NULL DEFAULT 'border-blue-300',
    "inputText" TEXT NOT NULL DEFAULT 'text-gray-900',
    "inputPlaceholder" TEXT NOT NULL DEFAULT 'text-gray-500',
    "buttonBg" TEXT NOT NULL DEFAULT 'from-green-500 to-green-700',
    "buttonText" TEXT NOT NULL DEFAULT 'text-white',
    "buttonShadow" TEXT NOT NULL DEFAULT 'shadow-green-200',
    "buttonHover" TEXT NOT NULL DEFAULT 'hover:from-green-600 hover:to-green-800',
    "borderRadius" TEXT NOT NULL DEFAULT 'rounded-xl',
    "shadow" TEXT NOT NULL DEFAULT 'shadow-lg',
    "welcomeMessage" TEXT NOT NULL DEFAULT 'Hi! How can I help you today?',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chatbot_customizations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "chatbot_customizations_geniId_key" ON "chatbot_customizations"("geniId");

-- CreateIndex
CREATE INDEX "conversations_geniId_visitorId_idx" ON "conversations"("geniId", "visitorId");
