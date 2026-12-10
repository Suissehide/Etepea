-- Un membre peut incarner plusieurs soignants dans un service.
ALTER TABLE "ServiceMembership" ADD COLUMN "soignantIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

UPDATE "ServiceMembership" SET "soignantIds" = ARRAY["soignantId"] WHERE "soignantId" IS NOT NULL;

ALTER TABLE "ServiceMembership" DROP CONSTRAINT "ServiceMembership_soignantId_fkey";
DROP INDEX "ServiceMembership_soignantId_idx";
ALTER TABLE "ServiceMembership" DROP COLUMN "soignantId";
