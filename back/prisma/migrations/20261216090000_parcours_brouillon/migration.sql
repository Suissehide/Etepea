-- Parcours en brouillon : les parcours existants restent publiés.
ALTER TABLE "PathwayTemplate" ADD COLUMN "draft" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "publishedAt" TIMESTAMP(3);
