-- MDS-41 : courriers types, documents du patient, médecin traitant.
-- AlterTable
ALTER TABLE "Patient" ADD COLUMN     "treatingPhysicianAddress" TEXT,
ADD COLUMN     "treatingPhysicianName" TEXT,
ADD COLUMN     "treatingPhysicianRpps" TEXT;

-- CreateTable
CREATE TABLE "LetterTemplate" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "body" TEXT NOT NULL,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LetterTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientLetter" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "recipient" TEXT,
    "content" TEXT NOT NULL,
    "authorName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PatientLetter_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LetterTemplate_serviceId_idx" ON "LetterTemplate"("serviceId");

-- CreateIndex
CREATE UNIQUE INDEX "LetterTemplate_id_serviceId_key" ON "LetterTemplate"("id", "serviceId");

-- CreateIndex
CREATE INDEX "PatientLetter_serviceId_idx" ON "PatientLetter"("serviceId");

-- CreateIndex
CREATE INDEX "PatientLetter_patientId_idx" ON "PatientLetter"("patientId");

-- CreateIndex
CREATE UNIQUE INDEX "PatientLetter_id_serviceId_key" ON "PatientLetter"("id", "serviceId");

-- AddForeignKey
ALTER TABLE "PatientLetter" ADD CONSTRAINT "PatientLetter_patientId_serviceId_fkey" FOREIGN KEY ("patientId", "serviceId") REFERENCES "PatientServiceFile"("patientId", "serviceId") ON DELETE CASCADE ON UPDATE CASCADE;

