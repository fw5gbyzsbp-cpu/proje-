-- CreateEnum
CREATE TYPE "MaliyetAsamasi" AS ENUM ('TEKLIF', 'UYGULAMA');

-- CreateEnum
CREATE TYPE "TeklifDurumu" AS ENUM ('TASLAK', 'GONDERILDI', 'KABUL', 'RED', 'REVIZE_EDILDI', 'IPTAL');

-- CreateEnum
CREATE TYPE "DolayliKategori" AS ENUM ('SANTIYE_PERSONELI', 'SANTIYE_KURULUM', 'ENERJI_SU_ILETISIM', 'ARAC_MAKINE_KIRA', 'SIGORTA', 'TEMINAT_FINANSMAN', 'RESMI_GIDERLER', 'ISG', 'GENEL_MERKEZ_PAYI', 'DIGER');

-- CreateEnum
CREATE TYPE "DolayliHesapTipi" AS ENUM ('AYLIK', 'GOTURU', 'ORAN');

-- CreateEnum
CREATE TYPE "AsamaGrubu" AS ENUM ('SOZLESME_SURECI', 'INSAAT_SURECI', 'KAPANIS');

-- CreateEnum
CREATE TYPE "AsamaDurumu" AS ENUM ('BEKLIYOR', 'DEVAM_EDIYOR', 'TAMAMLANDI', 'GEREKMIYOR');

-- AlterEnum
ALTER TYPE "ProjeDurumu" ADD VALUE 'SOZLESME_ASAMASI';

-- AlterTable
ALTER TABLE "dosyalar" ADD COLUMN     "aciklama" TEXT,
ADD COLUMN     "asamaId" UUID,
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "klasor" TEXT NOT NULL DEFAULT 'Genel',
ADD COLUMN     "projeId" UUID,
ADD COLUMN     "sha256" TEXT,
ADD COLUMN     "sonSurum" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "surum" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "kesif_revizyonlari" ADD COLUMN     "asama" "MaliyetAsamasi" NOT NULL DEFAULT 'TEKLIF';

-- CreateTable
CREATE TABLE "dolayli_maliyet_planlari" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "revizyonNo" INTEGER NOT NULL,
    "asama" "MaliyetAsamasi" NOT NULL DEFAULT 'TEKLIF',
    "aciklama" TEXT,
    "sureAy" DECIMAL(6,2) NOT NULL,
    "gecerliButce" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dolayli_maliyet_planlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dolayli_maliyet_kalemleri" (
    "id" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "siraNo" INTEGER NOT NULL,
    "kategori" "DolayliKategori" NOT NULL,
    "tanim" TEXT NOT NULL,
    "hesapTipi" "DolayliHesapTipi" NOT NULL,
    "aylikTutar" DECIMAL(18,2),
    "ayAdedi" DECIMAL(6,2),
    "oran" DECIMAL(7,4),
    "tutar" DECIMAL(18,2),
    "aciklama" TEXT,

    CONSTRAINT "dolayli_maliyet_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proje_teklifleri" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "teklifNo" INTEGER NOT NULL,
    "tarih" DATE NOT NULL,
    "gecerlilikTarihi" DATE,
    "dolayliPlanId" UUID,
    "riskOrani" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "karOrani" DECIMAL(5,2) NOT NULL,
    "indirimTutari" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "kdvOrani" DECIMAL(5,2) NOT NULL,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "dogrudanMaliyet" DECIMAL(18,2) NOT NULL,
    "dolayliMaliyet" DECIMAL(18,2) NOT NULL,
    "riskTutari" DECIMAL(18,2) NOT NULL,
    "karTutari" DECIMAL(18,2) NOT NULL,
    "teklifBedeli" DECIMAL(18,2) NOT NULL,
    "kdvTutari" DECIMAL(18,2) NOT NULL,
    "durum" "TeklifDurumu" NOT NULL DEFAULT 'TASLAK',
    "gonderimTarihi" DATE,
    "sonucTarihi" DATE,
    "isverenGeriBildirim" TEXT,
    "oncekiTeklifId" UUID,
    "aciklama" TEXT,
    "hazirlayanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "proje_teklifleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proje_teklifi_revizyonlari" (
    "teklifId" UUID NOT NULL,
    "revizyonId" UUID NOT NULL,

    CONSTRAINT "proje_teklifi_revizyonlari_pkey" PRIMARY KEY ("teklifId","revizyonId")
);

-- CreateTable
CREATE TABLE "proje_teklif_kalemleri" (
    "id" UUID NOT NULL,
    "teklifId" UUID NOT NULL,
    "kesifKalemiId" UUID,
    "siraNo" INTEGER NOT NULL,
    "numara" TEXT NOT NULL,
    "grup" BOOLEAN NOT NULL DEFAULT false,
    "derinlik" INTEGER NOT NULL DEFAULT 0,
    "pozNo" TEXT,
    "tanim" TEXT NOT NULL,
    "birim" "Birim" NOT NULL,
    "miktar" DECIMAL(18,3) NOT NULL,
    "maliyetBirimFiyat" DECIMAL(18,2) NOT NULL,
    "teklifBirimFiyat" DECIMAL(18,2) NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "proje_teklif_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proje_asamalari" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "grup" "AsamaGrubu" NOT NULL,
    "kod" TEXT,
    "ad" TEXT NOT NULL,
    "siraNo" INTEGER NOT NULL,
    "durum" "AsamaDurumu" NOT NULL DEFAULT 'BEKLIYOR',
    "planlananTarih" DATE,
    "gerceklesenTarih" DATE,
    "sorumluId" UUID,
    "aciklama" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "proje_asamalari_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dolayli_maliyet_planlari_projeId_revizyonNo_key" ON "dolayli_maliyet_planlari"("projeId", "revizyonNo");

-- CreateIndex
CREATE UNIQUE INDEX "proje_teklifleri_oncekiTeklifId_key" ON "proje_teklifleri"("oncekiTeklifId");

-- CreateIndex
CREATE UNIQUE INDEX "proje_teklifleri_projeId_teklifNo_key" ON "proje_teklifleri"("projeId", "teklifNo");

-- CreateIndex
CREATE INDEX "proje_teklif_kalemleri_teklifId_siraNo_idx" ON "proje_teklif_kalemleri"("teklifId", "siraNo");

-- CreateIndex
CREATE INDEX "proje_asamalari_projeId_grup_siraNo_idx" ON "proje_asamalari"("projeId", "grup", "siraNo");

-- CreateIndex
CREATE UNIQUE INDEX "proje_asamalari_projeId_kod_key" ON "proje_asamalari"("projeId", "kod");

-- CreateIndex
CREATE INDEX "dosyalar_projeId_klasor_sonSurum_idx" ON "dosyalar"("projeId", "klasor", "sonSurum");

-- AddForeignKey
ALTER TABLE "dosyalar" ADD CONSTRAINT "dosyalar_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dosyalar" ADD CONSTRAINT "dosyalar_asamaId_fkey" FOREIGN KEY ("asamaId") REFERENCES "proje_asamalari"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dolayli_maliyet_planlari" ADD CONSTRAINT "dolayli_maliyet_planlari_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dolayli_maliyet_kalemleri" ADD CONSTRAINT "dolayli_maliyet_kalemleri_planId_fkey" FOREIGN KEY ("planId") REFERENCES "dolayli_maliyet_planlari"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proje_teklifleri" ADD CONSTRAINT "proje_teklifleri_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proje_teklifleri" ADD CONSTRAINT "proje_teklifleri_dolayliPlanId_fkey" FOREIGN KEY ("dolayliPlanId") REFERENCES "dolayli_maliyet_planlari"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proje_teklifleri" ADD CONSTRAINT "proje_teklifleri_oncekiTeklifId_fkey" FOREIGN KEY ("oncekiTeklifId") REFERENCES "proje_teklifleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proje_teklifi_revizyonlari" ADD CONSTRAINT "proje_teklifi_revizyonlari_teklifId_fkey" FOREIGN KEY ("teklifId") REFERENCES "proje_teklifleri"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proje_teklifi_revizyonlari" ADD CONSTRAINT "proje_teklifi_revizyonlari_revizyonId_fkey" FOREIGN KEY ("revizyonId") REFERENCES "kesif_revizyonlari"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proje_teklif_kalemleri" ADD CONSTRAINT "proje_teklif_kalemleri_teklifId_fkey" FOREIGN KEY ("teklifId") REFERENCES "proje_teklifleri"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proje_asamalari" ADD CONSTRAINT "proje_asamalari_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proje_asamalari" ADD CONSTRAINT "proje_asamalari_sorumluId_fkey" FOREIGN KEY ("sorumluId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
