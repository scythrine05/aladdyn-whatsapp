/*
  Warnings:

  - You are about to drop the column `agentId` on the `chat_messages` table. All the data in the column will be lost.
  - You are about to drop the column `agentId` on the `scraped_pages` table. All the data in the column will be lost.
  - You are about to drop the `agents` table. If the table is not empty, all the data it contains will be lost.
  - Added the required column `genieId` to the `chat_messages` table without a default value. This is not possible if the table is not empty.
  - Added the required column `genieId` to the `scraped_pages` table without a default value. This is not possible if the table is not empty.
  - Made the column `name` on table `users` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "chat_messages" DROP CONSTRAINT "chat_messages_agentId_fkey";

-- DropForeignKey
ALTER TABLE "scraped_pages" DROP CONSTRAINT "scraped_pages_agentId_fkey";

-- AlterTable
ALTER TABLE "chat_messages" DROP COLUMN "agentId",
ADD COLUMN     "genieId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "scraped_pages" DROP COLUMN "agentId",
ADD COLUMN     "genieId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "name" SET NOT NULL;

-- DropTable
DROP TABLE "agents";

-- CreateTable
CREATE TABLE "genies" (
    "id" TEXT NOT NULL,
    "websiteId" TEXT NOT NULL,
    "websiteUrl" TEXT NOT NULL,
    "name" TEXT,
    "type" TEXT NOT NULL DEFAULT 'onboarding',
    "stage" INTEGER NOT NULL DEFAULT 1,
    "website_type" TEXT NOT NULL DEFAULT 'enterprise',
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT,

    CONSTRAINT "genies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prompts" (
    "id" TEXT NOT NULL,
    "genieId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "is_template" BOOLEAN NOT NULL DEFAULT false,
    "website_type" TEXT NOT NULL DEFAULT 'enterprise',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prompts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qualities" (
    "id" TEXT NOT NULL,
    "promptId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "is_template" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "qualities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stylings" (
    "id" TEXT NOT NULL,
    "genieId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stylings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "genies_websiteId_key" ON "genies"("websiteId");

-- AddForeignKey
ALTER TABLE "scraped_pages" ADD CONSTRAINT "scraped_pages_genieId_fkey" FOREIGN KEY ("genieId") REFERENCES "genies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_genieId_fkey" FOREIGN KEY ("genieId") REFERENCES "genies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompts" ADD CONSTRAINT "prompts_genieId_fkey" FOREIGN KEY ("genieId") REFERENCES "genies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qualities" ADD CONSTRAINT "qualities_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "prompts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stylings" ADD CONSTRAINT "stylings_genieId_fkey" FOREIGN KEY ("genieId") REFERENCES "genies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
