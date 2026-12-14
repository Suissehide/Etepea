-- CreateEnum
CREATE TYPE "LocationKind" AS ENUM ('PLATEAU', 'GROUPE', 'ATELIER', 'CONSULTATION');

-- AlterTable
ALTER TABLE "Location" ADD COLUMN     "capacity" INTEGER,
ADD COLUMN     "kind" "LocationKind";
