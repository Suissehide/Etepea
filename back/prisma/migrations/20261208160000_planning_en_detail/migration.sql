-- Planning en détail : planning:write est remplacée par six droits, donnés à tout rôle qui l'avait.

UPDATE "ServiceRoleDef"
SET "permissions" = array_append("permissions", 'planning-slots:create')
WHERE 'planning:write' = ANY("permissions") AND NOT ('planning-slots:create' = ANY("permissions"));

UPDATE "ServiceRoleDef"
SET "permissions" = array_append("permissions", 'planning-slots:update')
WHERE 'planning:write' = ANY("permissions") AND NOT ('planning-slots:update' = ANY("permissions"));

UPDATE "ServiceRoleDef"
SET "permissions" = array_append("permissions", 'planning-slots:delete')
WHERE 'planning:write' = ANY("permissions") AND NOT ('planning-slots:delete' = ANY("permissions"));

UPDATE "ServiceRoleDef"
SET "permissions" = array_append("permissions", 'planning-pathways:write')
WHERE 'planning:write' = ANY("permissions") AND NOT ('planning-pathways:write' = ANY("permissions"));

UPDATE "ServiceRoleDef"
SET "permissions" = array_append("permissions", 'forbidden-weeks:write')
WHERE 'planning:write' = ANY("permissions") AND NOT ('forbidden-weeks:write' = ANY("permissions"));

UPDATE "ServiceRoleDef"
SET "permissions" = array_append("permissions", 'planning:restore')
WHERE 'planning:write' = ANY("permissions") AND NOT ('planning:restore' = ANY("permissions"));

UPDATE "ServiceRoleDef"
SET "permissions" = array_remove("permissions", 'planning:write')
WHERE 'planning:write' = ANY("permissions");
