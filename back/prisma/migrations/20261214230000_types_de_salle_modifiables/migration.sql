-- Les types de salle deviennent une liste propre au service, modifiable.
ALTER TABLE "Service" ADD COLUMN "locationKinds" TEXT[] DEFAULT ARRAY['Plateau technique', 'Salle de groupe', 'Atelier', 'Bureau de consultation']::TEXT[];

ALTER TABLE "Location" ALTER COLUMN "kind" SET DATA TYPE TEXT USING (
  CASE "kind"
    WHEN 'PLATEAU' THEN 'Plateau technique'
    WHEN 'GROUPE' THEN 'Salle de groupe'
    WHEN 'ATELIER' THEN 'Atelier'
    WHEN 'CONSULTATION' THEN 'Bureau de consultation'
  END
);

DROP TYPE "LocationKind";
