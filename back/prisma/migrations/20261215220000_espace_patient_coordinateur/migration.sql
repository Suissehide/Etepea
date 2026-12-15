-- Le Coordinateur a tous les droits du service, Espace patient compris.
UPDATE "ServiceRoleDef"
SET "permissions" = array_append("permissions", 'patient-portal:manage')
WHERE "preset" = 'COORDINATEUR' AND NOT ('patient-portal:manage' = ANY("permissions"));
