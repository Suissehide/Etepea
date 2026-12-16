-- AlterTable
ALTER TABLE "ServiceFieldCategory" ADD COLUMN     "builtInFullWidth" JSONB;

-- AlterTable
ALTER TABLE "ServiceFieldDefinition" ADD COLUMN     "fullWidth" BOOLEAN;
