-- AlterTable
ALTER TABLE "projects" ADD COLUMN "resident_user_id" TEXT;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_resident_user_id_fkey" FOREIGN KEY ("resident_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
