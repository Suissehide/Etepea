-- Le motif d'un rendez-vous rejoint les notes de transmission de ses participants.
UPDATE "AppointmentPatient" ap
SET "transmissionNotes" = CASE
  WHEN ap."transmissionNotes" IS NULL OR btrim(ap."transmissionNotes") = '' THEN a."motif"
  ELSE a."motif" || E'\n' || ap."transmissionNotes"
END
FROM "Appointment" a
WHERE ap."appointmentId" = a."id"
  AND a."motif" IS NOT NULL AND btrim(a."motif") <> '';

ALTER TABLE "Appointment" DROP COLUMN "motif";

ALTER TABLE "PathwayTemplate" RENAME COLUMN "motifRequired" TO "transmissionNotesRequired";
