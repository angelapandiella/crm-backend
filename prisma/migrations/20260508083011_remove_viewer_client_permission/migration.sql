/*
  Warnings:

  - The values [VIEWER] on the enum `ClientPermission` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "ClientPermission_new" AS ENUM ('OWNER', 'EDITOR');
ALTER TABLE "public"."UserClient" ALTER COLUMN "permission" DROP DEFAULT;
ALTER TABLE "UserClient" ALTER COLUMN "permission" TYPE "ClientPermission_new" USING ("permission"::text::"ClientPermission_new");
ALTER TYPE "ClientPermission" RENAME TO "ClientPermission_old";
ALTER TYPE "ClientPermission_new" RENAME TO "ClientPermission";
DROP TYPE "public"."ClientPermission_old";
ALTER TABLE "UserClient" ALTER COLUMN "permission" SET DEFAULT 'EDITOR';
COMMIT;
