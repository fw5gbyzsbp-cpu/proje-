-- AlterTable
ALTER TABLE "sirket_ayarlari" ADD COLUMN     "uygulananYetkiSurumleri" TEXT[] DEFAULT ARRAY[]::TEXT[];
