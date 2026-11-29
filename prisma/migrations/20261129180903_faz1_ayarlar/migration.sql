-- AlterTable
ALTER TABLE "kesif_kalemleri" ADD COLUMN     "grup" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "sirket_ayarlari" ADD COLUMN     "sahaKilitGun" INTEGER NOT NULL DEFAULT 3;
