-- AlterEnum
ALTER TYPE "MaliyetKaynakTipi" ADD VALUE 'SATINALMA';

-- DropForeignKey
ALTER TABLE "irsaliye_kalemleri" DROP CONSTRAINT "irsaliye_kalemleri_malzemeId_fkey";

-- AlterTable
ALTER TABLE "irsaliye_kalemleri" ADD COLUMN     "birim" "Birim",
ADD COLUMN     "tanim" TEXT,
ALTER COLUMN "malzemeId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "onay_talepleri" ADD COLUMN     "ozet" TEXT,
ADD COLUMN     "projeId" UUID;

-- AddForeignKey
ALTER TABLE "irsaliye_kalemleri" ADD CONSTRAINT "irsaliye_kalemleri_malzemeId_fkey" FOREIGN KEY ("malzemeId") REFERENCES "malzemeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;
