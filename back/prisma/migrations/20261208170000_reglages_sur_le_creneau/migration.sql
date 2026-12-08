-- Le créneau posé porte ses propres réglages ; SlotTemplate ne garde que les étapes des parcours théoriques.
-- Avant : chaque Slot pointait vers un SlotTemplate « copie » (templateID null) qui portait ses réglages.
BEGIN;

-- 1. Réglages et lien vers l'étape sur le créneau.
ALTER TABLE "Slot"
  ADD COLUMN "capacity" INTEGER,
  ADD COLUMN "color" TEXT,
  ADD COLUMN "description" TEXT,
  ADD COLUMN "isIndividual" BOOLEAN,
  ADD COLUMN "locationID" TEXT,
  ADD COLUMN "stepID" TEXT,
  ADD COLUMN "thematicId" TEXT;

-- Le lien vient de la copie (posé par 20261208120000_lien_copie_etape) ; un créneau
-- qui pointait directement vers une étape (templateID renseigné) la garde comme lien.
UPDATE "Slot" s SET
  "capacity" = st."capacity",
  "color" = st."color",
  "description" = st."description",
  "isIndividual" = st."isIndividual",
  "locationID" = st."locationID",
  "thematicId" = st."thematicId",
  "stepID" = CASE WHEN st."templateID" IS NOT NULL THEN st.id ELSE st."sourceSlotTemplateID" END
FROM "SlotTemplate" st
WHERE st.id = s."slotTemplateID" AND st."serviceId" = s."serviceId";

ALTER TABLE "Slot"
  ALTER COLUMN "color" SET NOT NULL,
  ALTER COLUMN "isIndividual" SET NOT NULL;

-- 2. Qui anime chaque créneau.
CREATE TABLE "SlotSoignant" (
    "slotId" TEXT NOT NULL,
    "soignantId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,

    CONSTRAINT "SlotSoignant_pkey" PRIMARY KEY ("slotId","soignantId")
);

INSERT INTO "SlotSoignant" ("slotId", "soignantId", "serviceId", "establishmentId")
SELECT s.id, l."soignantId", s."serviceId", l."establishmentId"
FROM "Slot" s
JOIN "SlotTemplateSoignant" l ON l."slotTemplateId" = s."slotTemplateID" AND l."serviceId" = s."serviceId";

-- 3. Les copies disparaissent (leurs liens soignants partent en cascade). Une étape n'en est jamais une.
ALTER TABLE "Slot" DROP CONSTRAINT "Slot_slotTemplateID_serviceId_fkey";
DELETE FROM "SlotTemplate" st
WHERE st."templateID" IS NULL
  AND EXISTS (SELECT 1 FROM "Slot" s WHERE s."slotTemplateID" = st.id);

DROP INDEX "Slot_slotTemplateID_key";
DROP INDEX "Slot_slotTemplateID_serviceId_key";
ALTER TABLE "Slot" DROP COLUMN "slotTemplateID";

ALTER TABLE "SlotTemplate" DROP CONSTRAINT "SlotTemplate_sourceSlotTemplateID_fkey";
DROP INDEX "SlotTemplate_sourceSlotTemplateID_idx";
ALTER TABLE "SlotTemplate" DROP COLUMN "sourceSlotTemplateID";

-- 4. Index et clés.
CREATE INDEX "SlotSoignant_soignantId_idx" ON "SlotSoignant"("soignantId");
CREATE INDEX "SlotSoignant_serviceId_idx" ON "SlotSoignant"("serviceId");
CREATE INDEX "Slot_stepID_idx" ON "Slot"("stepID");
CREATE INDEX "Slot_locationID_idx" ON "Slot"("locationID");
CREATE INDEX "Slot_thematicId_idx" ON "Slot"("thematicId");

ALTER TABLE "SlotSoignant" ADD CONSTRAINT "SlotSoignant_slotId_serviceId_fkey" FOREIGN KEY ("slotId", "serviceId") REFERENCES "Slot"("id", "serviceId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SlotSoignant" ADD CONSTRAINT "SlotSoignant_soignantId_serviceId_fkey" FOREIGN KEY ("soignantId", "serviceId") REFERENCES "Soignant"("id", "serviceId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Slot" ADD CONSTRAINT "Slot_stepID_fkey" FOREIGN KEY ("stepID") REFERENCES "SlotTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Slot" ADD CONSTRAINT "Slot_locationID_fkey" FOREIGN KEY ("locationID") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Slot" ADD CONSTRAINT "Slot_thematicId_fkey" FOREIGN KEY ("thematicId") REFERENCES "Thematic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
