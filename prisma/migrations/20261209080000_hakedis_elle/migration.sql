-- AlterTable
ALTER TABLE "hakedis_kalemleri" ADD COLUMN     "elleDuzeltildi" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "hakedis_kesintileri" ADD COLUMN     "elle" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "hakedisler" ADD COLUMN     "ekIsTutari" DECIMAL(18,2) NOT NULL DEFAULT 0;

