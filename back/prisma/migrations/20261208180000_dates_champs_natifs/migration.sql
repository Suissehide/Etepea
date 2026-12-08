-- La date d'entrée et la date de sortie deviennent des champs natifs : elles prennent la tête
-- de l'onglet qui porte leur `dateField`, devant ses champs (configurables et natifs) décalés d'un rang.
BEGIN;
UPDATE "ServiceFieldDefinition" d
SET "order" = d."order" + 1
FROM "ServiceFieldCategory" c
WHERE d."categoryId" = c.id AND c."dateField" IS NOT NULL;

UPDATE "ServiceFieldCategory" c
SET "builtInOrder" = jsonb_build_object(c."dateField", 0) || COALESCE(
  (SELECT jsonb_object_agg(e.key, (e.value::text)::int + 1) FROM jsonb_each(c."builtInOrder") AS e),
  '{}'::jsonb
)
WHERE c."dateField" IS NOT NULL;
COMMIT;
