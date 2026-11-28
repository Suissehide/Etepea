-- Le type (ambulatoire, hospitalisation, téléphonique) repasse du créneau au rendez-vous.
ALTER TABLE "Appointment" ADD COLUMN "type" "AppointmentType";

UPDATE "Appointment" a
SET "type" = st."type"
FROM "Slot" s
JOIN "SlotTemplate" st ON st."id" = s."slotTemplateID"
WHERE s."id" = a."slotID" AND st."type" IS NOT NULL;

ALTER TABLE "SlotTemplate" DROP COLUMN "type";
