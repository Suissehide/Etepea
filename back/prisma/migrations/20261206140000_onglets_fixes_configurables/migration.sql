BEGIN;
ALTER TABLE "ServiceFieldCategory" ADD COLUMN "builtIn" TEXT;
ALTER TABLE "ServiceFieldCategory" ADD COLUMN "builtInOrder" JSONB;

CREATE UNIQUE INDEX "ServiceFieldCategory_serviceId_builtIn_key" ON "ServiceFieldCategory"("serviceId", "builtIn");

-- Les deux onglets fixes passent devant les catégories existantes.
UPDATE "ServiceFieldCategory" SET "order" = "order" + 2;

INSERT INTO "ServiceFieldCategory" (id, "establishmentId", "serviceId", label, "order", "builtIn", "builtInOrder")
SELECT 'c' || replace(gen_random_uuid()::text, '-', ''), s."establishmentId", s.id, d.label, d.ord, d.built_in, d.built_in_order::jsonb
FROM "Service" s CROSS JOIN (VALUES
  ('Informations générales', 0, 'identity', '{"lastName":0,"firstName":1,"gender":2,"birthDate":3,"phone1":4,"phone2":5,"email":6,"referringCaregiver":7,"notes":8}'),
  ('Profil & Contexte', 1, 'profile', '{"distance":0,"educationLevel":1,"occupation":2,"currentActivity":3}')
) AS d(label, ord, built_in, built_in_order);
COMMIT;
