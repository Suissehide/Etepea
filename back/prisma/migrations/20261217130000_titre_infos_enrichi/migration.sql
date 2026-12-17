-- Le titre des « Infos du service » prend le balisage du texte : plus de colonnes de format.
ALTER TABLE "Service" DROP COLUMN "infoTitleColor";
ALTER TABLE "Service" DROP COLUMN "infoTitleSize";
ALTER TABLE "Service" DROP COLUMN "infoTitleStyle";
