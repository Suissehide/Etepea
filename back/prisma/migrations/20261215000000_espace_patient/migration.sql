-- AlterTable
ALTER TABLE "Service" ADD COLUMN     "portalAbsenceDelayHours" INTEGER NOT NULL DEFAULT 24,
ADD COLUMN     "portalHours" TEXT,
ADD COLUMN     "portalPhone" TEXT;

-- AlterTable
ALTER TABLE "AppointmentPatient" ADD COLUMN     "absenceAnnouncedAt" TIMESTAMP(3),
ADD COLUMN     "absenceNote" TEXT;

-- CreateTable
CREATE TABLE "PatientAccount" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "termsAcceptedAt" TIMESTAMP(3),
    "termsVersion" TEXT,
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "linkTokenHash" TEXT,
    "linkExpiresAt" TIMESTAMP(3),
    "codeHash" TEXT,
    "codeExpiresAt" TIMESTAMP(3),
    "codeAttempts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PatientAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientPortalLog" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PatientPortalLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientDocument" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "sharedBy" TEXT NOT NULL,
    "sharedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "PatientDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PatientAccount_patientId_key" ON "PatientAccount"("patientId");

-- CreateIndex
CREATE UNIQUE INDEX "PatientAccount_linkTokenHash_key" ON "PatientAccount"("linkTokenHash");

-- CreateIndex
CREATE INDEX "PatientAccount_email_idx" ON "PatientAccount"("email");

-- CreateIndex
CREATE UNIQUE INDEX "PatientAccount_patientId_establishmentId_key" ON "PatientAccount"("patientId", "establishmentId");

-- CreateIndex
CREATE INDEX "PatientPortalLog_accountId_createdAt_idx" ON "PatientPortalLog"("accountId", "createdAt");

-- CreateIndex
CREATE INDEX "PatientDocument_serviceId_patientId_idx" ON "PatientDocument"("serviceId", "patientId");

-- CreateIndex
CREATE UNIQUE INDEX "PatientDocument_id_serviceId_key" ON "PatientDocument"("id", "serviceId");

-- AddForeignKey
ALTER TABLE "PatientAccount" ADD CONSTRAINT "PatientAccount_patientId_establishmentId_fkey" FOREIGN KEY ("patientId", "establishmentId") REFERENCES "Patient"("id", "establishmentId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientPortalLog" ADD CONSTRAINT "PatientPortalLog_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "PatientAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientDocument" ADD CONSTRAINT "PatientDocument_patientId_establishmentId_fkey" FOREIGN KEY ("patientId", "establishmentId") REFERENCES "Patient"("id", "establishmentId") ON DELETE CASCADE ON UPDATE CASCADE;

