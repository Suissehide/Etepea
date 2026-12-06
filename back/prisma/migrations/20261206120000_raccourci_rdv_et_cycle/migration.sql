-- Bouton « Nouveau rendez-vous » : accordé à tout rôle qui crée déjà des rendez-vous.
UPDATE "ServiceRoleDef"
SET "permissions" = array_append("permissions", 'appointment:shortcut')
WHERE 'appointment:create' = ANY("permissions") AND NOT ('appointment:shortcut' = ANY("permissions"));

-- Cycle de semaines : accordé à tout rôle qui le configurait déjà (planning:write).
UPDATE "ServiceRoleDef"
SET "permissions" = array_append("permissions", 'planning-cycle:write')
WHERE 'planning:write' = ANY("permissions") AND NOT ('planning-cycle:write' = ANY("permissions"));
