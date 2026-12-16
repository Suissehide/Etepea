-- Réglages › Espace patient : couleur, logo, personnes prévenues d'une absence annoncée.
ALTER TABLE "Service" ADD COLUMN "portalColor" TEXT;
ALTER TABLE "Service" ADD COLUMN "portalLogoAssetId" TEXT;
ALTER TABLE "Service" ADD COLUMN "portalAbsenceNotify" TEXT[] DEFAULT ARRAY['SESSION']::TEXT[];

-- Absence annoncée traitée par l'équipe.
ALTER TABLE "AppointmentPatient" ADD COLUMN "absenceHandledAt" TIMESTAMP(3);

ALTER TYPE "NotificationType" ADD VALUE 'ABSENCE_ANNOUNCED';
