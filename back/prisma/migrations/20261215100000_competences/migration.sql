-- MDS-46 : référentiel de compétences et suivi éducatif du patient.
CREATE TABLE "Competence" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "dimension" TEXT NOT NULL,
    "thematicIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Competence_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Competence_serviceId_idx" ON "Competence"("serviceId");
CREATE UNIQUE INDEX "Competence_id_serviceId_key" ON "Competence"("id", "serviceId");

ALTER TABLE "PatientServiceFile" ADD COLUMN "education" JSONB NOT NULL DEFAULT '{}';
