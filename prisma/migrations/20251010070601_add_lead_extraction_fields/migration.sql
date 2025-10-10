-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('JUNK', 'PROSPECTS', 'WARM_LEADS', 'POTENTIAL_CLIENTS', 'CONVERTED_CLIENTS');

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "email" TEXT,
ADD COLUMN     "meetingDetails" JSONB,
ADD COLUMN     "name" TEXT,
ADD COLUMN     "overallStatus" "LeadStatus" NOT NULL DEFAULT 'JUNK',
ADD COLUMN     "phoneNumber" TEXT,
ADD COLUMN     "purpose" TEXT,
ADD COLUMN     "requirement" TEXT;

-- CreateIndex
CREATE INDEX "conversations_overallStatus_idx" ON "conversations"("overallStatus");

-- CreateIndex
CREATE INDEX "conversations_email_idx" ON "conversations"("email");
