-- Recherche par parcours dans « Nouveau rendez-vous » : accordée à tout rôle qui crée déjà des rendez-vous.
UPDATE "ServiceRoleDef"
SET "permissions" = array_append("permissions", 'appointment:search-pathways')
WHERE 'appointment:create' = ANY("permissions") AND NOT ('appointment:search-pathways' = ANY("permissions"));
