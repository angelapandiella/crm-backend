/*
  Warnings:

  - The values [DRAFT] on the enum `ArticleStatus` will be removed. If these variants are still used in the database, this will fail.
  - The default value on `Article.status` is dropped — the orchestrator always sets the status explicitly when creating an article.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "ArticleStatus_new" AS ENUM ('GENERATING', 'REVIEW_PENDING', 'APPROVED', 'POSTED', 'FAILED', 'REJECTED');
ALTER TABLE "public"."Article" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Article" ALTER COLUMN "status" TYPE "ArticleStatus_new" USING ("status"::text::"ArticleStatus_new");
ALTER TYPE "ArticleStatus" RENAME TO "ArticleStatus_old";
ALTER TYPE "ArticleStatus_new" RENAME TO "ArticleStatus";
DROP TYPE "public"."ArticleStatus_old";
COMMIT;
