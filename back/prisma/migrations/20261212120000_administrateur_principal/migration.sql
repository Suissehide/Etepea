-- Administrateur principal désigné par le super-admin (voir `principalAdminId` dans le schéma).
ALTER TABLE "Establishment" ADD COLUMN "principalAdminId" TEXT;
