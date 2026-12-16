-- AlterTable
ALTER TABLE "PatientLetter" ADD COLUMN     "recipients" JSONB NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "Correspondent" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "specialty" TEXT,
    "rpps" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "mssante" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Correspondent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientCorrespondent" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "correspondentId" TEXT NOT NULL,
    "role" TEXT,
    "isTreatingPhysician" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PatientCorrespondent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Correspondent_serviceId_idx" ON "Correspondent"("serviceId");

-- CreateIndex
CREATE UNIQUE INDEX "Correspondent_id_serviceId_key" ON "Correspondent"("id", "serviceId");

-- CreateIndex
CREATE INDEX "PatientCorrespondent_serviceId_idx" ON "PatientCorrespondent"("serviceId");

-- CreateIndex
CREATE INDEX "PatientCorrespondent_correspondentId_idx" ON "PatientCorrespondent"("correspondentId");

-- CreateIndex
CREATE UNIQUE INDEX "PatientCorrespondent_id_serviceId_key" ON "PatientCorrespondent"("id", "serviceId");

-- CreateIndex
CREATE UNIQUE INDEX "PatientCorrespondent_patientId_serviceId_correspondentId_key" ON "PatientCorrespondent"("patientId", "serviceId", "correspondentId");

-- AddForeignKey
ALTER TABLE "PatientCorrespondent" ADD CONSTRAINT "PatientCorrespondent_correspondentId_serviceId_fkey" FOREIGN KEY ("correspondentId", "serviceId") REFERENCES "Correspondent"("id", "serviceId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientCorrespondent" ADD CONSTRAINT "PatientCorrespondent_patientId_serviceId_fkey" FOREIGN KEY ("patientId", "serviceId") REFERENCES "PatientServiceFile"("patientId", "serviceId") ON DELETE CASCADE ON UPDATE CASCADE;

-- Reprise : le médecin traitant saisi sur le patient devient un correspondant de chaque service
-- qui suit ce patient, lié à son dossier comme médecin traitant. Un même médecin (nom, RPPS,
-- adresse) n'est créé qu'une fois par service.
INSERT INTO "Correspondent" ("id", "establishmentId", "serviceId", "name", "specialty", "rpps", "address", "createdAt", "updatedAt")
SELECT DISTINCT ON (f."serviceId", k.cle)
  'c' || substr(md5(f."serviceId" || '|' || k.cle), 1, 24),
  f."establishmentId", f."serviceId", btrim(p."treatingPhysicianName"), 'Médecin généraliste',
  nullif(btrim(p."treatingPhysicianRpps"), ''), nullif(btrim(p."treatingPhysicianAddress"), ''),
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "PatientServiceFile" f
JOIN "Patient" p ON p."id" = f."patientId"
CROSS JOIN LATERAL (SELECT lower(btrim(p."treatingPhysicianName")) || '|' || coalesce(btrim(p."treatingPhysicianRpps"), '') || '|' || coalesce(lower(btrim(p."treatingPhysicianAddress")), '') AS cle) k
WHERE nullif(btrim(p."treatingPhysicianName"), '') IS NOT NULL;

INSERT INTO "PatientCorrespondent" ("id", "establishmentId", "serviceId", "patientId", "correspondentId", "role", "isTreatingPhysician", "createdAt")
SELECT
  'c' || substr(md5(f."serviceId" || '|' || f."patientId" || '|mt'), 1, 24),
  f."establishmentId", f."serviceId", f."patientId",
  'c' || substr(md5(f."serviceId" || '|' || lower(btrim(p."treatingPhysicianName")) || '|' || coalesce(btrim(p."treatingPhysicianRpps"), '') || '|' || coalesce(lower(btrim(p."treatingPhysicianAddress")), '')), 1, 24),
  NULL, true, CURRENT_TIMESTAMP
FROM "PatientServiceFile" f
JOIN "Patient" p ON p."id" = f."patientId"
WHERE nullif(btrim(p."treatingPhysicianName"), '') IS NOT NULL;

-- Le bloc destinataire passe dans la mise en page du courrier : on retire l'en-tête des modèles livrés,
-- et on accorde au genre du patient les phrases restées telles que livrées.
UPDATE "LetterTemplate" SET "body" = substr("body", length(E'{{medecin.nom}}\n{{medecin.adresse}}\n\n') + 1)
WHERE "body" LIKE E'{{medecin.nom}}\n{{medecin.adresse}}\n\n%';
UPDATE "LetterTemplate" SET "body" = replace("body", 'Votre patient {{patient.civilite}} {{patient.nom}}, né le', '{{patient.votre}} {{patient.civilite}} {{patient.nom}}, {{patient.ne}} le');
UPDATE "LetterTemplate" SET "body" = replace("body", 'débute le {{programme.debut}} le programme {{programme.nom}} de notre service.', 'débute le programme {{programme.nom}} de notre service le {{programme.debut}}.');
UPDATE "LetterTemplate" SET "body" = replace("body", 'a terminé le {{programme.fin}} le programme {{programme.nom}} de notre service.', 'a terminé le programme {{programme.nom}} de notre service le {{programme.fin}}.');
UPDATE "LetterTemplate" SET "body" = replace("body", 'négociés avec lui', 'négociés avec {{patient.lui}}');
UPDATE "LetterTemplate" SET "body" = replace("body", E'\nIl a suivi {{seances.suivies}}', E'\n{{patient.il}} a suivi {{seances.suivies}}');

-- AlterTable
ALTER TABLE "Patient" DROP COLUMN "treatingPhysicianAddress",
DROP COLUMN "treatingPhysicianName",
DROP COLUMN "treatingPhysicianRpps";
