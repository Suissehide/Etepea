-- Couleur et format du titre de l'encart « Infos du service ».
ALTER TABLE "Service" ADD COLUMN "infoTitleColor" TEXT;
ALTER TABLE "Service" ADD COLUMN "infoTitleSize" TEXT NOT NULL DEFAULT 'small';
ALTER TABLE "Service" ADD COLUMN "infoTitleStyle" TEXT NOT NULL DEFAULT 'bold';
