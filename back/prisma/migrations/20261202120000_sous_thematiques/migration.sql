-- Sous-thématiques : nom, durée, rôle ARS, rattachées à une ou plusieurs thématiques.
-- Le rendez-vous perd sa thématique propre (celle du créneau fait foi) et gagne une sous-thématique.

CREATE TABLE "SubThematic" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "duration" INTEGER NOT NULL,
    "role" "ThematicRole",
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "SubThematic_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SubThematicThematic" (
    "subThematicId" TEXT NOT NULL,
    "thematicId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,

    CONSTRAINT "SubThematicThematic_pkey" PRIMARY KEY ("subThematicId","thematicId")
);

CREATE INDEX "SubThematic_serviceId_idx" ON "SubThematic"("serviceId");
CREATE UNIQUE INDEX "SubThematic_serviceId_name_key" ON "SubThematic"("serviceId", "name");
CREATE UNIQUE INDEX "SubThematic_id_serviceId_key" ON "SubThematic"("id", "serviceId");
CREATE INDEX "SubThematicThematic_thematicId_idx" ON "SubThematicThematic"("thematicId");
CREATE INDEX "SubThematicThematic_serviceId_idx" ON "SubThematicThematic"("serviceId");

ALTER TABLE "SubThematicThematic" ADD CONSTRAINT "SubThematicThematic_subThematicId_serviceId_fkey" FOREIGN KEY ("subThematicId", "serviceId") REFERENCES "SubThematic"("id", "serviceId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SubThematicThematic" ADD CONSTRAINT "SubThematicThematic_thematicId_serviceId_fkey" FOREIGN KEY ("thematicId", "serviceId") REFERENCES "Thematic"("id", "serviceId") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Appointment" ADD COLUMN "subThematicId" TEXT;
CREATE INDEX "Appointment_subThematicId_idx" ON "Appointment"("subThematicId");
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_subThematicId_serviceId_fkey" FOREIGN KEY ("subThematicId", "serviceId") REFERENCES "SubThematic"("id", "serviceId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 1. Créneau sans thématique dont les rendez-vous en portent une seule : elle passe sur le créneau.
UPDATE "SlotTemplate" st SET "thematicId" = x."thematicId"
FROM (
  SELECT s."slotTemplateID", min(a."thematicId") AS "thematicId"
  FROM "Appointment" a JOIN "Slot" s ON s."id" = a."slotID"
  WHERE a."thematicId" IS NOT NULL
  GROUP BY s."slotTemplateID"
  HAVING count(DISTINCT a."thematicId") = 1
) x
WHERE st."id" = x."slotTemplateID" AND st."thematicId" IS NULL;

-- 2. Rendez-vous dont la thématique diffère de celle du créneau : elle devient une sous-thématique du même nom.
CREATE TABLE "_divergent" AS
SELECT a."id" AS "appointmentId", a."thematicId", st."thematicId" AS "slotThematicId"
FROM "Appointment" a
JOIN "Slot" s ON s."id" = a."slotID"
JOIN "SlotTemplate" st ON st."id" = s."slotTemplateID"
WHERE a."thematicId" IS NOT NULL AND a."thematicId" IS DISTINCT FROM st."thematicId";

INSERT INTO "SubThematic" ("id", "establishmentId", "serviceId", "name", "duration", "role")
SELECT 'c' || replace(gen_random_uuid()::text, '-', ''), t."establishmentId", t."serviceId", t."name", coalesce(t."duration", 30), t."role"
FROM "Thematic" t
WHERE t."id" IN (SELECT "thematicId" FROM "_divergent");

INSERT INTO "SubThematicThematic" ("subThematicId", "thematicId", "serviceId", "establishmentId")
SELECT DISTINCT sub."id", d."slotThematicId", sub."serviceId", sub."establishmentId"
FROM "_divergent" d
JOIN "Thematic" t ON t."id" = d."thematicId"
JOIN "SubThematic" sub ON sub."serviceId" = t."serviceId" AND sub."name" = t."name"
WHERE d."slotThematicId" IS NOT NULL;

UPDATE "Appointment" a SET "subThematicId" = sub."id"
FROM "_divergent" d
JOIN "Thematic" t ON t."id" = d."thematicId"
JOIN "SubThematic" sub ON sub."serviceId" = t."serviceId" AND sub."name" = t."name"
WHERE a."id" = d."appointmentId";

DROP TABLE "_divergent";

-- 3. Fin de la thématique propre au rendez-vous.
ALTER TABLE "Appointment" DROP CONSTRAINT "Appointment_thematicId_fkey";
DROP INDEX "Appointment_thematicId_idx";
ALTER TABLE "Appointment" DROP COLUMN "thematicId";
