-- CreateTable
CREATE TABLE "rapor_gonderimleri" (
    "id" UUID NOT NULL,
    "gonderenId" UUID NOT NULL,
    "aliciId" UUID NOT NULL,
    "baslik" TEXT NOT NULL,
    "altBaslik" TEXT,
    "href" TEXT NOT NULL,
    "ozet" TEXT[],
    "not" TEXT,
    "okunduAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rapor_gonderimleri_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "rapor_gonderimleri_aliciId_okunduAt_idx" ON "rapor_gonderimleri"("aliciId", "okunduAt");

-- CreateIndex
CREATE INDEX "rapor_gonderimleri_gonderenId_createdAt_idx" ON "rapor_gonderimleri"("gonderenId", "createdAt");

-- AddForeignKey
ALTER TABLE "rapor_gonderimleri" ADD CONSTRAINT "rapor_gonderimleri_gonderenId_fkey" FOREIGN KEY ("gonderenId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rapor_gonderimleri" ADD CONSTRAINT "rapor_gonderimleri_aliciId_fkey" FOREIGN KEY ("aliciId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

