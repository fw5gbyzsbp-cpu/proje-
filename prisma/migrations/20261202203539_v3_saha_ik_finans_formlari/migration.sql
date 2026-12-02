-- CreateEnum
CREATE TYPE "YakaTipi" AS ENUM ('MAVI_YAKA', 'BEYAZ_YAKA');

-- CreateEnum
CREATE TYPE "PuantajKodu" AS ENUM ('CALISTI', 'IZIN_UCRETLI', 'IZIN_UCRETSIZ', 'YILLIK_IZIN', 'RAPORLU', 'DEVAMSIZ', 'HAFTA_TATILI', 'RESMI_TATIL');

-- CreateEnum
CREATE TYPE "EkipmanSahiplik" AS ENUM ('OZMAL', 'KIRALIK', 'TASERON', 'LEASING');

-- CreateEnum
CREATE TYPE "TalepTipi" AS ENUM ('MALZEME', 'HIZMET', 'ALT_YUKLENICI');

-- CreateEnum
CREATE TYPE "TaseronKesintiTipi" AS ENUM ('YEMEK', 'KONAKLAMA', 'ULASIM', 'ISG_CEZASI', 'IS_CEZASI', 'MALZEME', 'EKIPMAN', 'AVANS', 'DIGER');

-- CreateEnum
CREATE TYPE "TransferDurumu" AS ENUM ('TASLAK', 'ONAYDA', 'ONAYLANDI', 'SEVK_EDILDI', 'TESLIM_ALINDI', 'REDDEDILDI', 'IPTAL');

-- CreateEnum
CREATE TYPE "BelgeTuru" AS ENUM ('ISG_EGITIMI', 'SAGLIK_RAPORU', 'MESLEKI_YETERLILIK', 'OPERATOR_BELGESI', 'EHLIYET', 'KIMLIK', 'DIPLOMA', 'DIGER');

-- CreateEnum
CREATE TYPE "IzinTuru" AS ENUM ('YILLIK', 'MAZERET', 'UCRETSIZ', 'RAPOR', 'DOGUM', 'EVLILIK', 'OLUM', 'DIGER');

-- CreateEnum
CREATE TYPE "FaturaYonu" AS ENUM ('ALIS', 'SATIS');

-- CreateEnum
CREATE TYPE "FinansHareketTipi" AS ENUM ('ODEME', 'TAHSILAT', 'VIRMAN', 'MASRAF', 'GELIR');

-- CreateEnum
CREATE TYPE "CekSenetTuru" AS ENUM ('CEK', 'SENET');

-- CreateEnum
CREATE TYPE "CekSenetDurumu" AS ENUM ('PORTFOYDE', 'TAHSILE_VERILDI', 'TAHSIL_EDILDI', 'CIROLANDI', 'ODENDI', 'KARSILIKSIZ', 'IPTAL');

-- CreateEnum
CREATE TYPE "TeminatYonu" AS ENUM ('VERILEN', 'ALINAN');

-- CreateEnum
CREATE TYPE "TeminatTuru" AS ENUM ('GECICI', 'KESIN', 'AVANS', 'EK_KESIN', 'DIGER');

-- CreateEnum
CREATE TYPE "TeminatDurumu" AS ENUM ('AKTIF', 'IADE_EDILDI', 'NAKDE_CEVRILDI', 'IPTAL');

-- CreateEnum
CREATE TYPE "NakitKategori" AS ENUM ('HAKEDIS_TAHSILATI', 'AVANS_TAHSILATI', 'SATIS_TAHSILATI', 'TASERON_ODEMESI', 'MALZEME_ODEMESI', 'ISCILIK_ODEMESI', 'EKIPMAN_ODEMESI', 'DOLAYLI_GIDER', 'FINANSMAN', 'VERGI_SGK', 'DIGER');

-- CreateEnum
CREATE TYPE "NakitYonu" AS ENUM ('GELIR', 'GIDER');

-- CreateEnum
CREATE TYPE "SatisDurumu" AS ENUM ('TASLAK', 'ONAYLANDI', 'KISMI_TESLIM', 'TESLIM_EDILDI', 'FATURALANDI', 'IPTAL');

-- AlterEnum
ALTER TYPE "Birim" ADD VALUE 'SEFER';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SozlesmeTipi" ADD VALUE 'EKIPMAN';
ALTER TYPE "SozlesmeTipi" ADD VALUE 'FINANSAL_KIRALAMA';
ALTER TYPE "SozlesmeTipi" ADD VALUE 'HIZMET';

-- AlterTable
ALTER TABLE "faturalar" ADD COLUMN     "hakedisId" UUID,
ADD COLUMN     "sozlesmesizHizmet" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "yon" "FaturaYonu" NOT NULL DEFAULT 'ALIS';

-- AlterTable
ALTER TABLE "imalat_kayitlari" ADD COLUMN     "ilerlemeFisiId" UUID;

-- AlterTable
ALTER TABLE "personeller" ADD COLUMN     "acilDurumKisi" TEXT,
ADD COLUMN     "acilDurumTelefon" TEXT,
ADD COLUMN     "adres" TEXT,
ADD COLUMN     "aylikUcret" DECIMAL(18,2),
ADD COLUMN     "dogumTarihi" DATE,
ADD COLUMN     "gorevUnvani" TEXT,
ADD COLUMN     "iban" TEXT,
ADD COLUMN     "orgBirimiId" UUID,
ADD COLUMN     "sgkCikisKodu" TEXT,
ADD COLUMN     "sgkCikisTarihi" DATE,
ADD COLUMN     "sgkGirisTarihi" DATE,
ADD COLUMN     "yakaTipi" "YakaTipi" NOT NULL DEFAULT 'MAVI_YAKA',
ADD COLUMN     "yoneticiPersonelId" UUID;

-- AlterTable
ALTER TABLE "puantajlar" ADD COLUMN     "durum" "PuantajKodu" NOT NULL DEFAULT 'CALISTI';

-- AlterTable
ALTER TABLE "satin_alma_talepleri" ADD COLUMN     "tip" "TalepTipi" NOT NULL DEFAULT 'MALZEME';

-- AlterTable
ALTER TABLE "stok_hareketleri" ADD COLUMN     "taseronCariId" UUID,
ADD COLUMN     "transferTalebiId" UUID;

-- CreateTable
CREATE TABLE "org_birimleri" (
    "id" UUID NOT NULL,
    "ad" TEXT NOT NULL,
    "parentId" UUID,
    "projeId" UUID,
    "yoneticiUserId" UUID,
    "siraNo" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "org_birimleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "personel_belgeleri" (
    "id" UUID NOT NULL,
    "personelId" UUID NOT NULL,
    "tur" "BelgeTuru" NOT NULL,
    "ad" TEXT NOT NULL,
    "belgeNo" TEXT,
    "verilisTarihi" DATE,
    "gecerlilikBitis" DATE,
    "dosyaId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "personel_belgeleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "izin_kayitlari" (
    "id" UUID NOT NULL,
    "personelId" UUID NOT NULL,
    "tur" "IzinTuru" NOT NULL,
    "baslangic" DATE NOT NULL,
    "bitis" DATE NOT NULL,
    "gun" DECIMAL(5,1) NOT NULL,
    "durum" "BelgeDurumu" NOT NULL DEFAULT 'TASLAK',
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "izin_kayitlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aylik_puantaj_kapanislari" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "yil" INTEGER NOT NULL,
    "ay" INTEGER NOT NULL,
    "kapatanId" UUID,
    "kapanis" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "bordroyaAktarildi" TIMESTAMP(3),
    "notlar" TEXT,

    CONSTRAINT "aylik_puantaj_kapanislari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ekipmanlar" (
    "id" UUID NOT NULL,
    "kod" TEXT NOT NULL,
    "ad" TEXT NOT NULL,
    "tur" TEXT NOT NULL,
    "plakaSeriNo" TEXT,
    "sahiplik" "EkipmanSahiplik" NOT NULL,
    "cariId" UUID,
    "sozlesmeId" UUID,
    "birim" "Birim" NOT NULL DEFAULT 'SAAT',
    "birimFiyat" DECIMAL(18,2),
    "operatorDahil" BOOLEAN NOT NULL DEFAULT true,
    "yakitDahil" BOOLEAN NOT NULL DEFAULT false,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ekipmanlar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ekipman_puantajlari" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "ekipmanId" UUID NOT NULL,
    "tarih" DATE NOT NULL,
    "calismaSaati" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "beklemeSaati" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "arizaSaati" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "seferSayisi" DECIMAL(7,2),
    "yakitLt" DECIMAL(9,2),
    "operatorPersonelId" UUID,
    "kesifKalemiId" UUID,
    "sozlesmeKalemiId" UUID,
    "hakedisMiktari" DECIMAL(18,3) NOT NULL,
    "birimFiyat" DECIMAL(18,2) NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,
    "aciklama" TEXT,
    "hakedisId" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "cihazId" UUID,
    "olusturanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ekipman_puantajlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "taseron_iscilik_puantajlari" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "taseronCariId" UUID NOT NULL,
    "sozlesmeKalemiId" UUID,
    "tarih" DATE NOT NULL,
    "meslekId" UUID,
    "kisiSayisi" INTEGER NOT NULL,
    "gunDegeri" DECIMAL(3,2) NOT NULL DEFAULT 1,
    "fazlaMesaiSaat" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "adamGunFiyati" DECIMAL(18,2) NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,
    "mahal" TEXT,
    "kesifKalemiId" UUID,
    "aciklama" TEXT,
    "hakedisId" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "cihazId" UUID,
    "olusturanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "taseron_iscilik_puantajlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "taseron_kesintileri" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "taseronCariId" UUID NOT NULL,
    "sozlesmeId" UUID,
    "tarih" DATE NOT NULL,
    "tip" "TaseronKesintiTipi" NOT NULL,
    "aciklama" TEXT NOT NULL,
    "miktar" DECIMAL(18,3) NOT NULL DEFAULT 1,
    "birimFiyat" DECIMAL(18,2) NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,
    "hakedisId" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "cihazId" UUID,
    "olusturanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "taseron_kesintileri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ilerleme_fisleri" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "no" INTEGER NOT NULL,
    "tarih" DATE NOT NULL,
    "donemBas" DATE,
    "donemBit" DATE,
    "durum" "BelgeDurumu" NOT NULL DEFAULT 'TASLAK',
    "aciklama" TEXT,
    "hazirlayanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ilerleme_fisleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "depo_transfer_talepleri" (
    "id" UUID NOT NULL,
    "no" TEXT NOT NULL,
    "kaynakDepoId" UUID NOT NULL,
    "hedefDepoId" UUID NOT NULL,
    "talepTarihi" DATE NOT NULL,
    "sevkTarihi" DATE,
    "teslimTarihi" DATE,
    "durum" "TransferDurumu" NOT NULL DEFAULT 'TASLAK',
    "talepEdenId" UUID,
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "depo_transfer_talepleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "depo_transfer_kalemleri" (
    "id" UUID NOT NULL,
    "talepId" UUID NOT NULL,
    "malzemeId" UUID NOT NULL,
    "istenen" DECIMAL(18,3) NOT NULL,
    "sevkEdilen" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "teslimAlinan" DECIMAL(18,3) NOT NULL DEFAULT 0,

    CONSTRAINT "depo_transfer_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "malzeme_sarfiyat_normlari" (
    "id" UUID NOT NULL,
    "sozlesmeKalemiId" UUID NOT NULL,
    "malzemeId" UUID NOT NULL,
    "birimBasinaMiktar" DECIMAL(18,4) NOT NULL,
    "fireOrani" DECIMAL(5,2) NOT NULL DEFAULT 0,

    CONSTRAINT "malzeme_sarfiyat_normlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "malzeme_mutabakatlari" (
    "id" UUID NOT NULL,
    "sozlesmeId" UUID NOT NULL,
    "donemBas" DATE NOT NULL,
    "donemBit" DATE NOT NULL,
    "durum" "BelgeDurumu" NOT NULL DEFAULT 'TASLAK',
    "hakedisId" UUID,
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "malzeme_mutabakatlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "malzeme_mutabakat_kalemleri" (
    "id" UUID NOT NULL,
    "mutabakatId" UUID NOT NULL,
    "malzemeId" UUID NOT NULL,
    "verilen" DECIMAL(18,3) NOT NULL,
    "iade" DECIMAL(18,3) NOT NULL,
    "teorikTuketim" DECIMAL(18,3) NOT NULL,
    "izinliFire" DECIMAL(18,3) NOT NULL,
    "fazlaKullanim" DECIMAL(18,3) NOT NULL,
    "birimFiyat" DECIMAL(18,2) NOT NULL,
    "kesintiTutari" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "malzeme_mutabakat_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "odeme_plani_kalemleri" (
    "id" UUID NOT NULL,
    "sozlesmeId" UUID NOT NULL,
    "siraNo" INTEGER NOT NULL,
    "vadeTarihi" DATE NOT NULL,
    "anapara" DECIMAL(18,2) NOT NULL,
    "faiz" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "kdv" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "tutar" DECIMAL(18,2) NOT NULL,
    "odendi" BOOLEAN NOT NULL DEFAULT false,
    "finansHareketiId" UUID,

    CONSTRAINT "odeme_plani_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teminat_mektuplari" (
    "id" UUID NOT NULL,
    "yon" "TeminatYonu" NOT NULL,
    "tur" "TeminatTuru" NOT NULL,
    "mektupNo" TEXT NOT NULL,
    "banka" TEXT NOT NULL,
    "bankaHesabiId" UUID,
    "cariId" UUID NOT NULL,
    "projeId" UUID,
    "sozlesmeId" UUID,
    "tutar" DECIMAL(18,2) NOT NULL,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "duzenlemeTarihi" DATE NOT NULL,
    "vadeTarihi" DATE,
    "komisyonOrani" DECIMAL(6,3),
    "durum" "TeminatDurumu" NOT NULL DEFAULT 'AKTIF',
    "iadeTarihi" DATE,
    "dosyaId" UUID,
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "teminat_mektuplari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "banka_hesaplari" (
    "id" UUID NOT NULL,
    "ad" TEXT NOT NULL,
    "banka" TEXT NOT NULL,
    "sube" TEXT,
    "iban" TEXT,
    "hesapNo" TEXT,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "acilisBakiyesi" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "muhasebeKodu" TEXT,
    "aktif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "banka_hesaplari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kasalar" (
    "id" UUID NOT NULL,
    "ad" TEXT NOT NULL,
    "projeId" UUID,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "acilisBakiyesi" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "muhasebeKodu" TEXT,
    "aktif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "kasalar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finans_hareketleri" (
    "id" UUID NOT NULL,
    "tip" "FinansHareketTipi" NOT NULL,
    "tarih" DATE NOT NULL,
    "bankaHesabiId" UUID,
    "kasaId" UUID,
    "hedefBankaHesabiId" UUID,
    "hedefKasaId" UUID,
    "cariId" UUID,
    "projeId" UUID,
    "faturaId" UUID,
    "hakedisId" UUID,
    "cekSenetId" UUID,
    "tutar" DECIMAL(18,2) NOT NULL,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "kur" DECIMAL(18,6) NOT NULL DEFAULT 1,
    "aciklama" TEXT,
    "belgeNo" TEXT,
    "muhasebeyeAktarildi" TIMESTAMP(3),
    "olusturanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finans_hareketleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cek_senetler" (
    "id" UUID NOT NULL,
    "tur" "CekSenetTuru" NOT NULL,
    "yon" "NakitYonu" NOT NULL,
    "no" TEXT NOT NULL,
    "banka" TEXT,
    "sube" TEXT,
    "borclu" TEXT,
    "cariId" UUID NOT NULL,
    "projeId" UUID,
    "duzenleme" DATE NOT NULL,
    "vade" DATE NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "durum" "CekSenetDurumu" NOT NULL DEFAULT 'PORTFOYDE',
    "ciroCariId" UUID,
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cek_senetler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fatura_kalemleri" (
    "id" UUID NOT NULL,
    "faturaId" UUID NOT NULL,
    "siraNo" INTEGER NOT NULL,
    "malzemeId" UUID,
    "tanim" TEXT NOT NULL,
    "birim" "Birim" NOT NULL,
    "miktar" DECIMAL(18,3) NOT NULL,
    "birimFiyat" DECIMAL(18,4) NOT NULL,
    "kdvOrani" DECIMAL(5,2) NOT NULL,
    "tevkifatOrani" TEXT,
    "tutar" DECIMAL(18,2) NOT NULL,
    "kdvTutari" DECIMAL(18,2) NOT NULL,
    "kesifKalemiId" UUID,
    "bilesen" "MaliyetBileseni",

    CONSTRAINT "fatura_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "satis_siparisleri" (
    "id" UUID NOT NULL,
    "no" TEXT NOT NULL,
    "cariId" UUID NOT NULL,
    "projeId" UUID,
    "tarih" DATE NOT NULL,
    "teslimTarihi" DATE,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "tutar" DECIMAL(18,2) NOT NULL,
    "kdvTutari" DECIMAL(18,2) NOT NULL,
    "toplamTutar" DECIMAL(18,2) NOT NULL,
    "durum" "SatisDurumu" NOT NULL DEFAULT 'TASLAK',
    "faturaId" UUID,
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "satis_siparisleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "satis_siparis_kalemleri" (
    "id" UUID NOT NULL,
    "siparisId" UUID NOT NULL,
    "siraNo" INTEGER NOT NULL,
    "malzemeId" UUID,
    "tanim" TEXT NOT NULL,
    "birim" "Birim" NOT NULL,
    "miktar" DECIMAL(18,3) NOT NULL,
    "birimFiyat" DECIMAL(18,4) NOT NULL,
    "kdvOrani" DECIMAL(5,2) NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "satis_siparis_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nakit_akis_planlari" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "revizyonNo" INTEGER NOT NULL,
    "asama" "MaliyetAsamasi" NOT NULL DEFAULT 'TEKLIF',
    "gecerli" BOOLEAN NOT NULL DEFAULT false,
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "nakit_akis_planlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nakit_akis_kalemleri" (
    "id" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "ay" DATE NOT NULL,
    "yon" "NakitYonu" NOT NULL,
    "kategori" "NakitKategori" NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,
    "aciklama" TEXT,

    CONSTRAINT "nakit_akis_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "personel_belgeleri_gecerlilikBitis_idx" ON "personel_belgeleri"("gecerlilikBitis");

-- CreateIndex
CREATE UNIQUE INDEX "aylik_puantaj_kapanislari_projeId_yil_ay_key" ON "aylik_puantaj_kapanislari"("projeId", "yil", "ay");

-- CreateIndex
CREATE UNIQUE INDEX "ekipmanlar_kod_key" ON "ekipmanlar"("kod");

-- CreateIndex
CREATE INDEX "ekipman_puantajlari_projeId_tarih_idx" ON "ekipman_puantajlari"("projeId", "tarih");

-- CreateIndex
CREATE UNIQUE INDEX "ekipman_puantajlari_projeId_ekipmanId_tarih_key" ON "ekipman_puantajlari"("projeId", "ekipmanId", "tarih");

-- CreateIndex
CREATE INDEX "taseron_iscilik_puantajlari_projeId_tarih_idx" ON "taseron_iscilik_puantajlari"("projeId", "tarih");

-- CreateIndex
CREATE INDEX "taseron_iscilik_puantajlari_taseronCariId_tarih_idx" ON "taseron_iscilik_puantajlari"("taseronCariId", "tarih");

-- CreateIndex
CREATE INDEX "taseron_kesintileri_taseronCariId_tarih_idx" ON "taseron_kesintileri"("taseronCariId", "tarih");

-- CreateIndex
CREATE UNIQUE INDEX "ilerleme_fisleri_projeId_no_key" ON "ilerleme_fisleri"("projeId", "no");

-- CreateIndex
CREATE UNIQUE INDEX "depo_transfer_talepleri_no_key" ON "depo_transfer_talepleri"("no");

-- CreateIndex
CREATE UNIQUE INDEX "malzeme_sarfiyat_normlari_sozlesmeKalemiId_malzemeId_key" ON "malzeme_sarfiyat_normlari"("sozlesmeKalemiId", "malzemeId");

-- CreateIndex
CREATE INDEX "odeme_plani_kalemleri_vadeTarihi_odendi_idx" ON "odeme_plani_kalemleri"("vadeTarihi", "odendi");

-- CreateIndex
CREATE INDEX "teminat_mektuplari_durum_vadeTarihi_idx" ON "teminat_mektuplari"("durum", "vadeTarihi");

-- CreateIndex
CREATE UNIQUE INDEX "banka_hesaplari_iban_key" ON "banka_hesaplari"("iban");

-- CreateIndex
CREATE INDEX "finans_hareketleri_cariId_tarih_idx" ON "finans_hareketleri"("cariId", "tarih");

-- CreateIndex
CREATE INDEX "finans_hareketleri_projeId_tarih_idx" ON "finans_hareketleri"("projeId", "tarih");

-- CreateIndex
CREATE INDEX "cek_senetler_durum_vade_idx" ON "cek_senetler"("durum", "vade");

-- CreateIndex
CREATE UNIQUE INDEX "satis_siparisleri_no_key" ON "satis_siparisleri"("no");

-- CreateIndex
CREATE UNIQUE INDEX "nakit_akis_planlari_projeId_revizyonNo_key" ON "nakit_akis_planlari"("projeId", "revizyonNo");

-- CreateIndex
CREATE INDEX "nakit_akis_kalemleri_planId_ay_idx" ON "nakit_akis_kalemleri"("planId", "ay");

-- CreateIndex
CREATE INDEX "stok_hareketleri_taseronCariId_malzemeId_idx" ON "stok_hareketleri"("taseronCariId", "malzemeId");

-- AddForeignKey
ALTER TABLE "personeller" ADD CONSTRAINT "personeller_orgBirimiId_fkey" FOREIGN KEY ("orgBirimiId") REFERENCES "org_birimleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "personeller" ADD CONSTRAINT "personeller_yoneticiPersonelId_fkey" FOREIGN KEY ("yoneticiPersonelId") REFERENCES "personeller"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imalat_kayitlari" ADD CONSTRAINT "imalat_kayitlari_ilerlemeFisiId_fkey" FOREIGN KEY ("ilerlemeFisiId") REFERENCES "ilerleme_fisleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stok_hareketleri" ADD CONSTRAINT "stok_hareketleri_taseronCariId_fkey" FOREIGN KEY ("taseronCariId") REFERENCES "cariler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stok_hareketleri" ADD CONSTRAINT "stok_hareketleri_transferTalebiId_fkey" FOREIGN KEY ("transferTalebiId") REFERENCES "depo_transfer_talepleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_birimleri" ADD CONSTRAINT "org_birimleri_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "org_birimleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_birimleri" ADD CONSTRAINT "org_birimleri_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_birimleri" ADD CONSTRAINT "org_birimleri_yoneticiUserId_fkey" FOREIGN KEY ("yoneticiUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "personel_belgeleri" ADD CONSTRAINT "personel_belgeleri_personelId_fkey" FOREIGN KEY ("personelId") REFERENCES "personeller"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "izin_kayitlari" ADD CONSTRAINT "izin_kayitlari_personelId_fkey" FOREIGN KEY ("personelId") REFERENCES "personeller"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aylik_puantaj_kapanislari" ADD CONSTRAINT "aylik_puantaj_kapanislari_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ekipmanlar" ADD CONSTRAINT "ekipmanlar_cariId_fkey" FOREIGN KEY ("cariId") REFERENCES "cariler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ekipmanlar" ADD CONSTRAINT "ekipmanlar_sozlesmeId_fkey" FOREIGN KEY ("sozlesmeId") REFERENCES "sozlesmeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ekipman_puantajlari" ADD CONSTRAINT "ekipman_puantajlari_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ekipman_puantajlari" ADD CONSTRAINT "ekipman_puantajlari_ekipmanId_fkey" FOREIGN KEY ("ekipmanId") REFERENCES "ekipmanlar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ekipman_puantajlari" ADD CONSTRAINT "ekipman_puantajlari_kesifKalemiId_fkey" FOREIGN KEY ("kesifKalemiId") REFERENCES "kesif_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ekipman_puantajlari" ADD CONSTRAINT "ekipman_puantajlari_sozlesmeKalemiId_fkey" FOREIGN KEY ("sozlesmeKalemiId") REFERENCES "sozlesme_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ekipman_puantajlari" ADD CONSTRAINT "ekipman_puantajlari_hakedisId_fkey" FOREIGN KEY ("hakedisId") REFERENCES "hakedisler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taseron_iscilik_puantajlari" ADD CONSTRAINT "taseron_iscilik_puantajlari_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taseron_iscilik_puantajlari" ADD CONSTRAINT "taseron_iscilik_puantajlari_taseronCariId_fkey" FOREIGN KEY ("taseronCariId") REFERENCES "cariler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taseron_iscilik_puantajlari" ADD CONSTRAINT "taseron_iscilik_puantajlari_sozlesmeKalemiId_fkey" FOREIGN KEY ("sozlesmeKalemiId") REFERENCES "sozlesme_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taseron_iscilik_puantajlari" ADD CONSTRAINT "taseron_iscilik_puantajlari_meslekId_fkey" FOREIGN KEY ("meslekId") REFERENCES "meslekler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taseron_iscilik_puantajlari" ADD CONSTRAINT "taseron_iscilik_puantajlari_kesifKalemiId_fkey" FOREIGN KEY ("kesifKalemiId") REFERENCES "kesif_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taseron_iscilik_puantajlari" ADD CONSTRAINT "taseron_iscilik_puantajlari_hakedisId_fkey" FOREIGN KEY ("hakedisId") REFERENCES "hakedisler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taseron_kesintileri" ADD CONSTRAINT "taseron_kesintileri_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taseron_kesintileri" ADD CONSTRAINT "taseron_kesintileri_taseronCariId_fkey" FOREIGN KEY ("taseronCariId") REFERENCES "cariler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taseron_kesintileri" ADD CONSTRAINT "taseron_kesintileri_sozlesmeId_fkey" FOREIGN KEY ("sozlesmeId") REFERENCES "sozlesmeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taseron_kesintileri" ADD CONSTRAINT "taseron_kesintileri_hakedisId_fkey" FOREIGN KEY ("hakedisId") REFERENCES "hakedisler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ilerleme_fisleri" ADD CONSTRAINT "ilerleme_fisleri_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "depo_transfer_talepleri" ADD CONSTRAINT "depo_transfer_talepleri_kaynakDepoId_fkey" FOREIGN KEY ("kaynakDepoId") REFERENCES "depolar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "depo_transfer_talepleri" ADD CONSTRAINT "depo_transfer_talepleri_hedefDepoId_fkey" FOREIGN KEY ("hedefDepoId") REFERENCES "depolar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "depo_transfer_kalemleri" ADD CONSTRAINT "depo_transfer_kalemleri_talepId_fkey" FOREIGN KEY ("talepId") REFERENCES "depo_transfer_talepleri"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "depo_transfer_kalemleri" ADD CONSTRAINT "depo_transfer_kalemleri_malzemeId_fkey" FOREIGN KEY ("malzemeId") REFERENCES "malzemeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "malzeme_sarfiyat_normlari" ADD CONSTRAINT "malzeme_sarfiyat_normlari_sozlesmeKalemiId_fkey" FOREIGN KEY ("sozlesmeKalemiId") REFERENCES "sozlesme_kalemleri"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "malzeme_sarfiyat_normlari" ADD CONSTRAINT "malzeme_sarfiyat_normlari_malzemeId_fkey" FOREIGN KEY ("malzemeId") REFERENCES "malzemeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "malzeme_mutabakatlari" ADD CONSTRAINT "malzeme_mutabakatlari_sozlesmeId_fkey" FOREIGN KEY ("sozlesmeId") REFERENCES "sozlesmeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "malzeme_mutabakatlari" ADD CONSTRAINT "malzeme_mutabakatlari_hakedisId_fkey" FOREIGN KEY ("hakedisId") REFERENCES "hakedisler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "malzeme_mutabakat_kalemleri" ADD CONSTRAINT "malzeme_mutabakat_kalemleri_mutabakatId_fkey" FOREIGN KEY ("mutabakatId") REFERENCES "malzeme_mutabakatlari"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "malzeme_mutabakat_kalemleri" ADD CONSTRAINT "malzeme_mutabakat_kalemleri_malzemeId_fkey" FOREIGN KEY ("malzemeId") REFERENCES "malzemeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odeme_plani_kalemleri" ADD CONSTRAINT "odeme_plani_kalemleri_sozlesmeId_fkey" FOREIGN KEY ("sozlesmeId") REFERENCES "sozlesmeler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teminat_mektuplari" ADD CONSTRAINT "teminat_mektuplari_cariId_fkey" FOREIGN KEY ("cariId") REFERENCES "cariler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teminat_mektuplari" ADD CONSTRAINT "teminat_mektuplari_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teminat_mektuplari" ADD CONSTRAINT "teminat_mektuplari_sozlesmeId_fkey" FOREIGN KEY ("sozlesmeId") REFERENCES "sozlesmeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teminat_mektuplari" ADD CONSTRAINT "teminat_mektuplari_bankaHesabiId_fkey" FOREIGN KEY ("bankaHesabiId") REFERENCES "banka_hesaplari"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kasalar" ADD CONSTRAINT "kasalar_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finans_hareketleri" ADD CONSTRAINT "finans_hareketleri_bankaHesabiId_fkey" FOREIGN KEY ("bankaHesabiId") REFERENCES "banka_hesaplari"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finans_hareketleri" ADD CONSTRAINT "finans_hareketleri_kasaId_fkey" FOREIGN KEY ("kasaId") REFERENCES "kasalar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finans_hareketleri" ADD CONSTRAINT "finans_hareketleri_hedefBankaHesabiId_fkey" FOREIGN KEY ("hedefBankaHesabiId") REFERENCES "banka_hesaplari"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finans_hareketleri" ADD CONSTRAINT "finans_hareketleri_hedefKasaId_fkey" FOREIGN KEY ("hedefKasaId") REFERENCES "kasalar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finans_hareketleri" ADD CONSTRAINT "finans_hareketleri_cariId_fkey" FOREIGN KEY ("cariId") REFERENCES "cariler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finans_hareketleri" ADD CONSTRAINT "finans_hareketleri_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finans_hareketleri" ADD CONSTRAINT "finans_hareketleri_faturaId_fkey" FOREIGN KEY ("faturaId") REFERENCES "faturalar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finans_hareketleri" ADD CONSTRAINT "finans_hareketleri_hakedisId_fkey" FOREIGN KEY ("hakedisId") REFERENCES "hakedisler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finans_hareketleri" ADD CONSTRAINT "finans_hareketleri_cekSenetId_fkey" FOREIGN KEY ("cekSenetId") REFERENCES "cek_senetler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cek_senetler" ADD CONSTRAINT "cek_senetler_cariId_fkey" FOREIGN KEY ("cariId") REFERENCES "cariler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cek_senetler" ADD CONSTRAINT "cek_senetler_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fatura_kalemleri" ADD CONSTRAINT "fatura_kalemleri_faturaId_fkey" FOREIGN KEY ("faturaId") REFERENCES "faturalar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fatura_kalemleri" ADD CONSTRAINT "fatura_kalemleri_malzemeId_fkey" FOREIGN KEY ("malzemeId") REFERENCES "malzemeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fatura_kalemleri" ADD CONSTRAINT "fatura_kalemleri_kesifKalemiId_fkey" FOREIGN KEY ("kesifKalemiId") REFERENCES "kesif_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "satis_siparisleri" ADD CONSTRAINT "satis_siparisleri_cariId_fkey" FOREIGN KEY ("cariId") REFERENCES "cariler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "satis_siparisleri" ADD CONSTRAINT "satis_siparisleri_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "satis_siparisleri" ADD CONSTRAINT "satis_siparisleri_faturaId_fkey" FOREIGN KEY ("faturaId") REFERENCES "faturalar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "satis_siparis_kalemleri" ADD CONSTRAINT "satis_siparis_kalemleri_siparisId_fkey" FOREIGN KEY ("siparisId") REFERENCES "satis_siparisleri"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "satis_siparis_kalemleri" ADD CONSTRAINT "satis_siparis_kalemleri_malzemeId_fkey" FOREIGN KEY ("malzemeId") REFERENCES "malzemeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nakit_akis_planlari" ADD CONSTRAINT "nakit_akis_planlari_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nakit_akis_kalemleri" ADD CONSTRAINT "nakit_akis_kalemleri_planId_fkey" FOREIGN KEY ("planId") REFERENCES "nakit_akis_planlari"("id") ON DELETE CASCADE ON UPDATE CASCADE;
