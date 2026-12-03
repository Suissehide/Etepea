-- Encart « Infos du service » affiché dans le panneau à toute l'équipe.
ALTER TABLE "Service" ADD COLUMN "infoEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Service" ADD COLUMN "infoTitle" TEXT;
ALTER TABLE "Service" ADD COLUMN "infoText" TEXT;
