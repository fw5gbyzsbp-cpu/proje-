-- CreateEnum
CREATE TYPE "BordroDurumu" AS ENUM ('TASLAK', 'ONAYLANDI');

-- CreateTable
CREATE TABLE "bordro_parametreleri" (
    "yil" INTEGER NOT NULL,
    "asgariBrut" DECIMAL(18,2) NOT NULL,
    "sgkTavanKatsayi" DECIMAL(5,2) NOT NULL DEFAULT 7.5,
    "sgkIsci" DECIMAL(6,3) NOT NULL DEFAULT 14,
    "issizlikIsci" DECIMAL(6,3) NOT NULL DEFAULT 1,
    "sgkIsveren" DECIMAL(6,3) NOT NULL DEFAULT 20.75,
    "tesvikPuan" DECIMAL(6,3) NOT NULL DEFAULT 5,
    "issizlikIsveren" DECIMAL(6,3) NOT NULL DEFAULT 2,
    "damga" DECIMAL(6,3) NOT NULL DEFAULT 0.759,
    "dilimler" JSONB NOT NULL,
    "ucretlerNet" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bordro_parametreleri_pkey" PRIMARY KEY ("yil")
);

-- CreateTable
CREATE TABLE "bordrolar" (
    "id" UUID NOT NULL,
    "yil" INTEGER NOT NULL,
    "ay" INTEGER NOT NULL,
    "durum" "BordroDurumu" NOT NULL DEFAULT 'TASLAK',
    "hesaplayanId" UUID,
    "onaylayanId" UUID,
    "onayTarihi" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bordrolar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bordro_satirlari" (
    "id" UUID NOT NULL,
    "bordroId" UUID NOT NULL,
    "personelId" UUID NOT NULL,
    "gun" DECIMAL(5,2) NOT NULL,
    "fazlaMesaiSaat" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "kaynakTutar" DECIMAL(18,2) NOT NULL,
    "brut" DECIMAL(18,2) NOT NULL,
    "sgkMatrahi" DECIMAL(18,2) NOT NULL,
    "sgkIsci" DECIMAL(18,2) NOT NULL,
    "issizlikIsci" DECIMAL(18,2) NOT NULL,
    "gvMatrahi" DECIMAL(18,2) NOT NULL,
    "gelirVergisi" DECIMAL(18,2) NOT NULL,
    "gvIstisna" DECIMAL(18,2) NOT NULL,
    "damga" DECIMAL(18,2) NOT NULL,
    "damgaIstisna" DECIMAL(18,2) NOT NULL,
    "net" DECIMAL(18,2) NOT NULL,
    "sgkIsveren" DECIMAL(18,2) NOT NULL,
    "issizlikIsveren" DECIMAL(18,2) NOT NULL,
    "maliyet" DECIMAL(18,2) NOT NULL,
    "kumulatifMatrah" DECIMAL(18,2) NOT NULL,
    "projeler" JSONB,

    CONSTRAINT "bordro_satirlari_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bordrolar_yil_ay_key" ON "bordrolar"("yil", "ay");

-- CreateIndex
CREATE UNIQUE INDEX "bordro_satirlari_bordroId_personelId_key" ON "bordro_satirlari"("bordroId", "personelId");

-- AddForeignKey
ALTER TABLE "bordro_satirlari" ADD CONSTRAINT "bordro_satirlari_bordroId_fkey" FOREIGN KEY ("bordroId") REFERENCES "bordrolar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bordro_satirlari" ADD CONSTRAINT "bordro_satirlari_personelId_fkey" FOREIGN KEY ("personelId") REFERENCES "personeller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

