-- AlterTable
ALTER TABLE "PostQueue" ADD COLUMN     "keywordId" TEXT;

-- AddForeignKey
ALTER TABLE "PostQueue" ADD CONSTRAINT "PostQueue_keywordId_fkey" FOREIGN KEY ("keywordId") REFERENCES "SeoKeyword"("id") ON DELETE SET NULL ON UPDATE CASCADE;
