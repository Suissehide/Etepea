-- AlterTable
ALTER TABLE "PatientAccount" ADD COLUMN     "reminderEmail" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "reminderPush" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "PatientPushSubscription" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PatientPushSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PatientPushSubscription_endpoint_key" ON "PatientPushSubscription"("endpoint");

-- CreateIndex
CREATE INDEX "PatientPushSubscription_accountId_idx" ON "PatientPushSubscription"("accountId");

-- AddForeignKey
ALTER TABLE "PatientPushSubscription" ADD CONSTRAINT "PatientPushSubscription_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "PatientAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
