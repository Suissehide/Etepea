-- Proches d'un patient (MDS-91) : comptes de l'espace patient rattachés au compte du patient, sans dossier propre.
ALTER TABLE "PatientAccount" ALTER COLUMN "patientId" DROP NOT NULL;
ALTER TABLE "PatientAccount" ADD COLUMN "ownerId" TEXT;
ALTER TABLE "PatientAccount" ADD COLUMN "caregiverName" TEXT;
ALTER TABLE "PatientAccount" ADD COLUMN "caregiverRelation" TEXT;
ALTER TABLE "PatientAccount" ADD COLUMN "caregiverScopes" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE INDEX "PatientAccount_ownerId_idx" ON "PatientAccount"("ownerId");

ALTER TABLE "PatientAccount" ADD CONSTRAINT "PatientAccount_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "PatientAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
