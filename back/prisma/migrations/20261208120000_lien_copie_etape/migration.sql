-- Une copie posée par un parcours garde l'id de l'étape théorique dont elle vient.
BEGIN;
ALTER TABLE "SlotTemplate" ADD COLUMN "sourceSlotTemplateID" TEXT;

CREATE INDEX "SlotTemplate_sourceSlotTemplateID_idx" ON "SlotTemplate"("sourceSlotTemplateID");

ALTER TABLE "SlotTemplate" ADD CONSTRAINT "SlotTemplate_sourceSlotTemplateID_fkey" FOREIGN KEY ("sourceSlotTemplateID") REFERENCES "SlotTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Réparation des copies existantes : même règle que findSourceSlotTemplate.
-- Le décalage stocké intègre les semaines interdites ; on retire celles franchies depuis le début
-- du parcours pour retrouver le décalage de l'étape, et on garde le stocké si rien ne correspond.
-- Une seule étape ce jour-là : c'est elle ; sinon l'heure départage ; sinon la copie reste sans lien.
WITH copies AS (
  SELECT c.id, c."startTime", p.id AS pathway_id, p."templateID" AS pathway_template_id,
    c."offsetDays" AS stocke,
    c."offsetDays" - 7 * (
      SELECT count(*) FROM "ForbiddenWeek" fw
      WHERE fw."serviceId" = p."serviceId"
        AND fw."startOfWeek" >= date_trunc('week', p."startDate")::date
        AND fw."startOfWeek" < date_trunc('week', p."startDate" + (c."offsetDays" / 7) * 7)::date
    )::int AS brut
  FROM "SlotTemplate" c
  JOIN "Slot" s ON s."slotTemplateID" = c.id
  JOIN "Pathway" p ON p.id = s."pathwayID"
  WHERE c."templateID" IS NULL AND p."templateID" IS NOT NULL
),
candidats AS (
  SELECT co.id AS copie_id, co.pathway_id, e.id AS etape_id,
    e."startTime" = co."startTime" AS meme_heure,
    CASE WHEN e."offsetDays" = co.brut THEN 1 ELSE 2 END AS rang
  FROM copies co
  JOIN "SlotTemplate" e ON e."templateID" = co.pathway_template_id
  WHERE e."offsetDays" IN (co.brut, co.stocke)
),
meme_jour AS (
  SELECT c.* FROM candidats c
  WHERE c.rang = (SELECT min(c2.rang) FROM candidats c2 WHERE c2.copie_id = c.copie_id)
),
choix AS (
  SELECT copie_id, min(pathway_id) AS pathway_id,
    CASE
      WHEN count(*) = 1 THEN min(etape_id)
      WHEN count(*) FILTER (WHERE meme_heure) = 1 THEN min(etape_id) FILTER (WHERE meme_heure)
    END AS etape_id
  FROM meme_jour
  GROUP BY copie_id
),
-- Deux copies d'un même parcours ne se disputent pas une étape : dans le doute, aucune n'est liée.
uniques AS (
  SELECT copie_id, etape_id FROM choix ch
  WHERE ch.etape_id IS NOT NULL
    AND (SELECT count(*) FROM choix o WHERE o.pathway_id = ch.pathway_id AND o.etape_id = ch.etape_id) = 1
)
UPDATE "SlotTemplate" st SET "sourceSlotTemplateID" = u.etape_id
FROM uniques u
WHERE st.id = u.copie_id;
COMMIT;
