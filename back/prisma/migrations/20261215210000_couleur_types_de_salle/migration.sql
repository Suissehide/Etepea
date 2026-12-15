-- Couleur choisie pour chaque type de salle (nom du type → ton d'étiquette).
ALTER TABLE "Service" ADD COLUMN "locationKindTons" JSONB NOT NULL DEFAULT '{}';
