-- CreateEnum
CREATE TYPE "BolumTipi" AS ENUM ('DAIRE', 'DUKKAN', 'OFIS', 'DEPO', 'OTOPARK', 'DIGER');

-- CreateEnum
CREATE TYPE "BolumDurumu" AS ENUM ('SATISTA', 'REZERVE', 'SATILDI', 'ARSA_SAHIBI', 'SATIS_DISI');

-- CreateEnum
CREATE TYPE "BolumSatisDurumu" AS ENUM ('REZERVE', 'SATILDI', 'IPTAL');

-- CreateEnum
CREATE TYPE "TaksitTuru" AS ENUM ('PESINAT', 'TAKSIT', 'ARA_ODEME', 'KREDI');

-- AlterEnum
ALTER TYPE "CariTipi" ADD VALUE 'MUSTERI';

-- CreateTable
CREATE TABLE "bagimsiz_bolumler" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "kod" TEXT NOT NULL,
    "blok" TEXT,
    "kat" TEXT NOT NULL,
    "katSira" INTEGER NOT NULL DEFAULT 0,
    "no" TEXT NOT NULL,
    "tip" "BolumTipi" NOT NULL DEFAULT 'DAIRE',
    "odaSayisi" TEXT,
    "brutM2" DECIMAL(10,2) NOT NULL,
    "netM2" DECIMAL(10,2),
    "cephe" TEXT,
    "listeFiyati" DECIMAL(18,2) NOT NULL,
    "durum" "BolumDurumu" NOT NULL DEFAULT 'SATISTA',
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bagimsiz_bolumler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bolum_satislari" (
    "id" UUID NOT NULL,
    "no" TEXT NOT NULL,
    "bolumId" UUID NOT NULL,
    "cariId" UUID NOT NULL,
    "tarih" DATE NOT NULL,
    "durum" "BolumSatisDurumu" NOT NULL,
    "satisFiyati" DECIMAL(18,2) NOT NULL,
    "kdvOrani" DECIMAL(5,2) NOT NULL,
    "kdvTutari" DECIMAL(18,2) NOT NULL,
    "toplamTutar" DECIMAL(18,2) NOT NULL,
    "rezervasyonBitis" DATE,
    "tapuTarihi" DATE,
    "teslimTarihi" DATE,
    "iptalTarihi" DATE,
    "iptalNedeni" TEXT,
    "aciklama" TEXT,
    "olusturanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bolum_satislari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "satis_taksitleri" (
    "id" UUID NOT NULL,
    "satisId" UUID NOT NULL,
    "siraNo" INTEGER NOT NULL,
    "tur" "TaksitTuru" NOT NULL,
    "vadeTarihi" DATE NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,
    "aciklama" TEXT,

    CONSTRAINT "satis_taksitleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "satis_tahsilatlari" (
    "id" UUID NOT NULL,
    "satisId" UUID NOT NULL,
    "finansHareketiId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "satis_tahsilatlari_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bagimsiz_bolumler_projeId_kod_key" ON "bagimsiz_bolumler"("projeId", "kod");

-- CreateIndex
CREATE UNIQUE INDEX "bolum_satislari_no_key" ON "bolum_satislari"("no");

-- CreateIndex
CREATE INDEX "bolum_satislari_bolumId_idx" ON "bolum_satislari"("bolumId");

-- CreateIndex
CREATE INDEX "satis_taksitleri_vadeTarihi_idx" ON "satis_taksitleri"("vadeTarihi");

-- CreateIndex
CREATE UNIQUE INDEX "satis_tahsilatlari_finansHareketiId_key" ON "satis_tahsilatlari"("finansHareketiId");

-- AddForeignKey
ALTER TABLE "bagimsiz_bolumler" ADD CONSTRAINT "bagimsiz_bolumler_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bolum_satislari" ADD CONSTRAINT "bolum_satislari_bolumId_fkey" FOREIGN KEY ("bolumId") REFERENCES "bagimsiz_bolumler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bolum_satislari" ADD CONSTRAINT "bolum_satislari_cariId_fkey" FOREIGN KEY ("cariId") REFERENCES "cariler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "satis_taksitleri" ADD CONSTRAINT "satis_taksitleri_satisId_fkey" FOREIGN KEY ("satisId") REFERENCES "bolum_satislari"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "satis_tahsilatlari" ADD CONSTRAINT "satis_tahsilatlari_satisId_fkey" FOREIGN KEY ("satisId") REFERENCES "bolum_satislari"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "satis_tahsilatlari" ADD CONSTRAINT "satis_tahsilatlari_finansHareketiId_fkey" FOREIGN KEY ("finansHareketiId") REFERENCES "finans_hareketleri"("id") ON DELETE CASCADE ON UPDATE CASCADE;

