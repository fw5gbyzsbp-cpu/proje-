-- CreateEnum
CREATE TYPE "Birim" AS ENUM ('M2', 'M3', 'MT', 'TON', 'KG', 'ADET', 'PALET', 'LT', 'SAAT', 'GUN', 'AY', 'SET', 'GOTURU');

-- CreateEnum
CREATE TYPE "ParaBirimi" AS ENUM ('TRY', 'USD', 'EUR');

-- CreateEnum
CREATE TYPE "MaliyetBileseni" AS ENUM ('MALZEME', 'ISCILIK', 'TASERON', 'MAKINE', 'GENEL_GIDER');

-- CreateEnum
CREATE TYPE "ProjeDurumu" AS ENUM ('TEKLIF', 'DEVAM_EDIYOR', 'DURDURULDU', 'TAMAMLANDI', 'IPTAL');

-- CreateEnum
CREATE TYPE "BelgeDurumu" AS ENUM ('TASLAK', 'ONAYDA', 'ONAYLANDI', 'REDDEDILDI', 'IPTAL');

-- CreateEnum
CREATE TYPE "UcretTipi" AS ENUM ('GUNLUK', 'SAATLIK', 'AYLIK');

-- CreateEnum
CREATE TYPE "CariTipi" AS ENUM ('TEDARIKCI', 'TASERON', 'ISVEREN', 'DIGER');

-- CreateEnum
CREATE TYPE "StokHareketTipi" AS ENUM ('GIRIS', 'CIKIS', 'TRANSFER_CIKIS', 'TRANSFER_GIRIS', 'IADE', 'SAYIM_FARKI');

-- CreateEnum
CREATE TYPE "TalepDurumu" AS ENUM ('TASLAK', 'ONAYDA', 'ONAYLANDI', 'TEKLIF_TOPLANIYOR', 'SIPARISE_DONUSTU', 'REDDEDILDI', 'IPTAL');

-- CreateEnum
CREATE TYPE "SiparisDurumu" AS ENUM ('TASLAK', 'ONAYDA', 'ONAYLANDI', 'KISMI_TESLIM', 'TAMAMLANDI', 'IPTAL');

-- CreateEnum
CREATE TYPE "SozlesmeTipi" AS ENUM ('ISVEREN', 'TASERON', 'TEDARIK');

-- CreateEnum
CREATE TYPE "FiyatTipi" AS ENUM ('BIRIM_FIYAT', 'GOTURU', 'KARMA');

-- CreateEnum
CREATE TYPE "HakedisDurumu" AS ENUM ('TASLAK', 'ONAYDA', 'ONAYLANDI', 'ODENDI', 'REDDEDILDI');

-- CreateEnum
CREATE TYPE "KesintiTipi" AS ENUM ('AVANS_MAHSUBU', 'TEMINAT', 'STOPAJ', 'KDV_TEVKIFATI', 'SGK', 'DAMGA_VERGISI', 'CEZA', 'MALZEME_BEDELI', 'DIGER');

-- CreateEnum
CREATE TYPE "AvansYonu" AS ENUM ('VERILEN', 'ALINAN');

-- CreateEnum
CREATE TYPE "BagimlilikTipi" AS ENUM ('FS', 'SS', 'FF', 'SF');

-- CreateEnum
CREATE TYPE "BelgeTipi" AS ENUM ('SATIN_ALMA_TALEBI', 'SIPARIS', 'HAKEDIS', 'KESIF_REVIZYONU', 'SOZLESME', 'STOK_TRANSFERI', 'GUNLUK_RAPOR');

-- CreateEnum
CREATE TYPE "OnayKarari" AS ENUM ('BEKLIYOR', 'ONAYLANDI', 'REDDEDILDI', 'ATLANDI');

-- CreateEnum
CREATE TYPE "MaliyetKaynakTipi" AS ENUM ('PUANTAJ', 'BETON', 'DEMIR', 'DUVAR_MALZEMESI', 'STOK_CIKIS', 'FATURA', 'HAKEDIS', 'MANUEL');

-- CreateEnum
CREATE TYPE "SyncIslem" AS ENUM ('CREATE', 'UPDATE', 'DELETE');

-- CreateEnum
CREATE TYPE "SyncSonuc" AS ENUM ('UYGULANDI', 'CAKISMA', 'REDDEDILDI');

-- CreateEnum
CREATE TYPE "WebhookDurumu" AS ENUM ('BEKLIYOR', 'GONDERILDI', 'BASARISIZ');

-- CreateTable
CREATE TABLE "sirket_ayarlari" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "unvan" TEXT NOT NULL,
    "vergiDairesi" TEXT,
    "vergiNo" TEXT,
    "adres" TEXT,
    "telefon" TEXT,
    "eposta" TEXT,
    "logoDosyaId" UUID,
    "varsayilanKdv" DECIMAL(5,2) NOT NULL DEFAULT 20,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "fazlaMesaiKatsayisi" DECIMAL(4,2) NOT NULL DEFAULT 1.5,
    "gunlukCalismaSaati" DECIMAL(4,2) NOT NULL DEFAULT 9,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sirket_ayarlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "licenses" (
    "id" UUID NOT NULL,
    "lisansAnahtari" TEXT NOT NULL,
    "musteriUnvani" TEXT NOT NULL,
    "maxKullanici" INTEGER NOT NULL,
    "maxEszamanliOturum" INTEGER NOT NULL,
    "moduller" TEXT[],
    "baslangic" TIMESTAMP(3) NOT NULL,
    "bitis" TIMESTAMP(3) NOT NULL,
    "imzaliIcerik" TEXT NOT NULL,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "yuklenmeTarihi" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "licenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "kod" TEXT NOT NULL,
    "ad" TEXT NOT NULL,
    "sistemRolu" BOOLEAN NOT NULL DEFAULT false,
    "yetkiler" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "eposta" TEXT NOT NULL,
    "adSoyad" TEXT NOT NULL,
    "telefon" TEXT,
    "sifreHash" TEXT NOT NULL,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "roleId" UUID NOT NULL,
    "sonGiris" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "cihazId" UUID,
    "ipAdresi" TEXT,
    "userAgent" TEXT,
    "olusturma" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sonAktivite" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sonaErme" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "revokeNedeni" TEXT,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cihazlar" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "ad" TEXT,
    "sonSenkron" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cihazlar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_mutasyonlari" (
    "id" UUID NOT NULL,
    "istemciMutasyonId" TEXT NOT NULL,
    "cihazId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "varlik" TEXT NOT NULL,
    "varlikId" UUID NOT NULL,
    "islem" "SyncIslem" NOT NULL,
    "bazVersiyon" INTEGER,
    "veri" JSONB NOT NULL,
    "istemciZamani" TIMESTAMP(3) NOT NULL,
    "sunucuZamani" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sonuc" "SyncSonuc" NOT NULL,
    "sonucDetay" JSONB,

    CONSTRAINT "sync_mutasyonlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "userId" UUID,
    "varlik" TEXT NOT NULL,
    "varlikId" TEXT NOT NULL,
    "islem" TEXT NOT NULL,
    "onceki" JSONB,
    "sonraki" JSONB,
    "ipAdresi" TEXT,
    "zaman" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dosyalar" (
    "id" UUID NOT NULL,
    "ad" TEXT NOT NULL,
    "mimeTipi" TEXT NOT NULL,
    "boyut" INTEGER NOT NULL,
    "depolamaYolu" TEXT NOT NULL,
    "varlik" TEXT,
    "varlikId" UUID,
    "yukleyenId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dosyalar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projeler" (
    "id" UUID NOT NULL,
    "kod" TEXT NOT NULL,
    "ad" TEXT NOT NULL,
    "isverenCariId" UUID,
    "il" TEXT,
    "ilce" TEXT,
    "adres" TEXT,
    "baslangic" DATE,
    "planlananBitis" DATE,
    "durum" "ProjeDurumu" NOT NULL DEFAULT 'DEVAM_EDIYOR',
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "projeler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proje_uyeleri" (
    "projeId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "roleId" UUID,

    CONSTRAINT "proje_uyeleri_pkey" PRIMARY KEY ("projeId","userId")
);

-- CreateTable
CREATE TABLE "cariler" (
    "id" UUID NOT NULL,
    "kod" TEXT NOT NULL,
    "unvan" TEXT NOT NULL,
    "tipler" "CariTipi"[],
    "vergiDairesi" TEXT,
    "vergiNo" TEXT,
    "tcKimlikNo" TEXT,
    "telefon" TEXT,
    "eposta" TEXT,
    "adres" TEXT,
    "iban" TEXT,
    "disSistemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "cariler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "poz_kutuphaneleri" (
    "id" UUID NOT NULL,
    "ad" TEXT NOT NULL,
    "yil" INTEGER,
    "aciklama" TEXT,

    CONSTRAINT "poz_kutuphaneleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pozlar" (
    "id" UUID NOT NULL,
    "kutuphaneId" UUID NOT NULL,
    "pozNo" TEXT NOT NULL,
    "tanim" TEXT NOT NULL,
    "uzunTanim" TEXT,
    "birim" "Birim" NOT NULL,
    "birimFiyat" DECIMAL(18,2) NOT NULL,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "malzemeFiyat" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "iscilikFiyat" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "taseronFiyat" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "makineFiyat" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pozlar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kesifler" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "ad" TEXT NOT NULL,
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kesifler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kesif_revizyonlari" (
    "id" UUID NOT NULL,
    "kesifId" UUID NOT NULL,
    "revizyonNo" INTEGER NOT NULL,
    "aciklama" TEXT,
    "durum" "BelgeDurumu" NOT NULL DEFAULT 'TASLAK',
    "gecerliButce" BOOLEAN NOT NULL DEFAULT false,
    "onaylanmaTarihi" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kesif_revizyonlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kesif_kalemleri" (
    "id" UUID NOT NULL,
    "revizyonId" UUID NOT NULL,
    "parentId" UUID,
    "siraNo" INTEGER NOT NULL,
    "pozId" UUID,
    "pozNo" TEXT,
    "tanim" TEXT NOT NULL,
    "birim" "Birim" NOT NULL,
    "miktar" DECIMAL(18,3) NOT NULL,
    "malzemeBirimFiyat" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "iscilikBirimFiyat" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "taseronBirimFiyat" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "makineBirimFiyat" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "birimFiyat" DECIMAL(18,2) NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,
    "oncekiKalemId" UUID,

    CONSTRAINT "kesif_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maliyet_hareketleri" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "kesifKalemiId" UUID,
    "bilesen" "MaliyetBileseni" NOT NULL,
    "kaynakTipi" "MaliyetKaynakTipi" NOT NULL,
    "kaynakId" UUID NOT NULL,
    "tarih" DATE NOT NULL,
    "aciklama" TEXT,
    "tutar" DECIMAL(18,2) NOT NULL,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "kur" DECIMAL(18,6) NOT NULL DEFAULT 1,
    "tutarTry" DECIMAL(18,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maliyet_hareketleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meslekler" (
    "id" UUID NOT NULL,
    "ad" TEXT NOT NULL,
    "varsayilanBilesen" "MaliyetBileseni" NOT NULL DEFAULT 'ISCILIK',

    CONSTRAINT "meslekler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "personeller" (
    "id" UUID NOT NULL,
    "adSoyad" TEXT NOT NULL,
    "tcKimlikNo" TEXT,
    "telefon" TEXT,
    "meslekId" UUID NOT NULL,
    "taseronCariId" UUID,
    "ucretTipi" "UcretTipi" NOT NULL DEFAULT 'GUNLUK',
    "gunlukUcret" DECIMAL(18,2),
    "saatlikUcret" DECIMAL(18,2),
    "fazlaMesaiSaatUcreti" DECIMAL(18,2),
    "iseGiris" DATE,
    "istenCikis" DATE,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "personeller_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "puantajlar" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "personelId" UUID NOT NULL,
    "tarih" DATE NOT NULL,
    "gunDegeri" DECIMAL(3,2) NOT NULL,
    "fazlaMesaiSaat" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "kesifKalemiId" UUID,
    "yevmiye" DECIMAL(18,2) NOT NULL,
    "fazlaMesaiSaatUcreti" DECIMAL(18,2) NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,
    "aciklama" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "cihazId" UUID,
    "olusturanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "puantajlar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "beton_girisleri" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "tarih" DATE NOT NULL,
    "saat" TEXT,
    "tedarikciId" UUID,
    "irsaliyeNo" TEXT NOT NULL,
    "plaka" TEXT,
    "betonSinifi" TEXT NOT NULL,
    "katki" TEXT,
    "miktarM3" DECIMAL(18,3) NOT NULL,
    "dokumMahalli" TEXT NOT NULL,
    "kesifKalemiId" UUID,
    "pompaKullanildi" BOOLEAN NOT NULL DEFAULT false,
    "birimFiyat" DECIMAL(18,2) NOT NULL,
    "kdvOrani" DECIMAL(5,2) NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,
    "kdvTutari" DECIMAL(18,2) NOT NULL,
    "toplamTutar" DECIMAL(18,2) NOT NULL,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "kur" DECIMAL(18,6) NOT NULL DEFAULT 1,
    "numuneAlindi" BOOLEAN NOT NULL DEFAULT false,
    "aciklama" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "cihazId" UUID,
    "olusturanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "beton_girisleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "demir_girisleri" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "tarih" DATE NOT NULL,
    "tedarikciId" UUID,
    "irsaliyeNo" TEXT NOT NULL,
    "plaka" TEXT,
    "birimFiyat" DECIMAL(18,2) NOT NULL,
    "kdvOrani" DECIMAL(5,2) NOT NULL,
    "toplamKg" DECIMAL(18,3) NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,
    "kdvTutari" DECIMAL(18,2) NOT NULL,
    "toplamTutar" DECIMAL(18,2) NOT NULL,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "kur" DECIMAL(18,6) NOT NULL DEFAULT 1,
    "depoId" UUID,
    "aciklama" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "cihazId" UUID,
    "olusturanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "demir_girisleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "demir_giris_kalemleri" (
    "id" UUID NOT NULL,
    "demirGirisiId" UUID NOT NULL,
    "cap" INTEGER NOT NULL,
    "miktarKg" DECIMAL(18,3) NOT NULL,
    "birimFiyat" DECIMAL(18,2),
    "tutar" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "demir_giris_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "duvar_malzeme_girisleri" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "tarih" DATE NOT NULL,
    "tedarikciId" UUID,
    "malzemeId" UUID NOT NULL,
    "irsaliyeNo" TEXT,
    "plaka" TEXT,
    "paletAdedi" DECIMAL(18,3),
    "adet" DECIMAL(18,3) NOT NULL,
    "birim" "Birim" NOT NULL DEFAULT 'ADET',
    "birimFiyat" DECIMAL(18,2) NOT NULL,
    "kdvOrani" DECIMAL(5,2) NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,
    "kdvTutari" DECIMAL(18,2) NOT NULL,
    "toplamTutar" DECIMAL(18,2) NOT NULL,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "kur" DECIMAL(18,6) NOT NULL DEFAULT 1,
    "depoId" UUID,
    "aciklama" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "cihazId" UUID,
    "olusturanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "duvar_malzeme_girisleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "imalat_kayitlari" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "tarih" DATE NOT NULL,
    "kesifKalemiId" UUID,
    "sozlesmeKalemiId" UUID,
    "taseronCariId" UUID,
    "tanim" TEXT NOT NULL,
    "mahal" TEXT,
    "birim" "Birim" NOT NULL,
    "miktar" DECIMAL(18,3) NOT NULL,
    "olcuAdet" DECIMAL(18,3),
    "olcuEn" DECIMAL(18,3),
    "olcuBoy" DECIMAL(18,3),
    "olcuYukseklik" DECIMAL(18,3),
    "malzemeId" UUID,
    "aciklama" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "cihazId" UUID,
    "olusturanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "imalat_kayitlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gunluk_raporlar" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "tarih" DATE NOT NULL,
    "havaDurumu" TEXT,
    "sicaklikMin" DECIMAL(4,1),
    "sicaklikMax" DECIMAL(4,1),
    "calismaDurumu" TEXT,
    "yapilanIsler" TEXT,
    "santiyeNotlari" TEXT,
    "isgNotlari" TEXT,
    "ozetAnlikGoruntu" JSONB,
    "durum" "BelgeDurumu" NOT NULL DEFAULT 'TASLAK',
    "hazirlayanId" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "cihazId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "gunluk_raporlar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "malzeme_gruplari" (
    "id" UUID NOT NULL,
    "ad" TEXT NOT NULL,
    "parentId" UUID,

    CONSTRAINT "malzeme_gruplari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "malzemeler" (
    "id" UUID NOT NULL,
    "kod" TEXT NOT NULL,
    "ad" TEXT NOT NULL,
    "grupId" UUID,
    "birim" "Birim" NOT NULL,
    "paletIcerigi" DECIMAL(18,3),
    "m2BasinaAdet" DECIMAL(18,3),
    "varsayilanKdv" DECIMAL(5,2),
    "stokTakibi" BOOLEAN NOT NULL DEFAULT true,
    "disSistemKodu" TEXT,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "malzemeler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "depolar" (
    "id" UUID NOT NULL,
    "kod" TEXT NOT NULL,
    "ad" TEXT NOT NULL,
    "projeId" UUID,
    "aktif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "depolar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stok_hareketleri" (
    "id" UUID NOT NULL,
    "depoId" UUID NOT NULL,
    "malzemeId" UUID NOT NULL,
    "tip" "StokHareketTipi" NOT NULL,
    "tarih" DATE NOT NULL,
    "miktar" DECIMAL(18,3) NOT NULL,
    "birimMaliyet" DECIMAL(18,4),
    "kesifKalemiId" UUID,
    "transferGrupId" UUID,
    "kaynakTipi" TEXT,
    "kaynakId" UUID,
    "aciklama" TEXT,
    "olusturanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stok_hareketleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "satin_alma_talepleri" (
    "id" UUID NOT NULL,
    "no" TEXT NOT NULL,
    "projeId" UUID NOT NULL,
    "talepTarihi" DATE NOT NULL,
    "ihtiyacTarihi" DATE,
    "aciliyet" INTEGER NOT NULL DEFAULT 2,
    "aciklama" TEXT,
    "durum" "TalepDurumu" NOT NULL DEFAULT 'TASLAK',
    "talepEdenId" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "cihazId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "satin_alma_talepleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "talep_kalemleri" (
    "id" UUID NOT NULL,
    "talepId" UUID NOT NULL,
    "malzemeId" UUID,
    "tanim" TEXT NOT NULL,
    "birim" "Birim" NOT NULL,
    "miktar" DECIMAL(18,3) NOT NULL,
    "kesifKalemiId" UUID,
    "aciklama" TEXT,

    CONSTRAINT "talep_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teklifler" (
    "id" UUID NOT NULL,
    "talepId" UUID NOT NULL,
    "tedarikciId" UUID NOT NULL,
    "teklifNo" TEXT,
    "teklifTarihi" DATE NOT NULL,
    "gecerlilik" DATE,
    "vadeGun" INTEGER NOT NULL DEFAULT 0,
    "teslimGun" INTEGER,
    "nakliyeDahil" BOOLEAN NOT NULL DEFAULT true,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "kur" DECIMAL(18,6) NOT NULL DEFAULT 1,
    "tutar" DECIMAL(18,2) NOT NULL,
    "kdvTutari" DECIMAL(18,2) NOT NULL,
    "toplamTutar" DECIMAL(18,2) NOT NULL,
    "secildi" BOOLEAN NOT NULL DEFAULT false,
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teklifler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teklif_kalemleri" (
    "id" UUID NOT NULL,
    "teklifId" UUID NOT NULL,
    "talepKalemiId" UUID NOT NULL,
    "malzemeId" UUID,
    "miktar" DECIMAL(18,3) NOT NULL,
    "birimFiyat" DECIMAL(18,4) NOT NULL,
    "kdvOrani" DECIMAL(5,2) NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "teklif_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "siparisler" (
    "id" UUID NOT NULL,
    "no" TEXT NOT NULL,
    "projeId" UUID NOT NULL,
    "tedarikciId" UUID NOT NULL,
    "talepId" UUID,
    "teklifId" UUID,
    "siparisTarihi" DATE NOT NULL,
    "teslimTarihi" DATE,
    "vadeGun" INTEGER NOT NULL DEFAULT 0,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "kur" DECIMAL(18,6) NOT NULL DEFAULT 1,
    "tutar" DECIMAL(18,2) NOT NULL,
    "kdvTutari" DECIMAL(18,2) NOT NULL,
    "toplamTutar" DECIMAL(18,2) NOT NULL,
    "durum" "SiparisDurumu" NOT NULL DEFAULT 'TASLAK',
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "siparisler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "siparis_kalemleri" (
    "id" UUID NOT NULL,
    "siparisId" UUID NOT NULL,
    "malzemeId" UUID,
    "tanim" TEXT NOT NULL,
    "birim" "Birim" NOT NULL,
    "miktar" DECIMAL(18,3) NOT NULL,
    "teslimAlinan" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "birimFiyat" DECIMAL(18,4) NOT NULL,
    "kdvOrani" DECIMAL(5,2) NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,
    "kesifKalemiId" UUID,

    CONSTRAINT "siparis_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "irsaliyeler" (
    "id" UUID NOT NULL,
    "irsaliyeNo" TEXT NOT NULL,
    "tarih" DATE NOT NULL,
    "tedarikciId" UUID NOT NULL,
    "siparisId" UUID,
    "depoId" UUID NOT NULL,
    "plaka" TEXT,
    "teslimAlanId" UUID,
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "irsaliyeler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "irsaliye_kalemleri" (
    "id" UUID NOT NULL,
    "irsaliyeId" UUID NOT NULL,
    "siparisKalemiId" UUID,
    "malzemeId" UUID NOT NULL,
    "miktar" DECIMAL(18,3) NOT NULL,
    "birimFiyat" DECIMAL(18,4),

    CONSTRAINT "irsaliye_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "faturalar" (
    "id" UUID NOT NULL,
    "faturaNo" TEXT NOT NULL,
    "ettn" TEXT,
    "tarih" DATE NOT NULL,
    "cariId" UUID NOT NULL,
    "projeId" UUID,
    "irsaliyeId" UUID,
    "vadeTarihi" DATE,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "kur" DECIMAL(18,6) NOT NULL DEFAULT 1,
    "tutar" DECIMAL(18,2) NOT NULL,
    "kdvTutari" DECIMAL(18,2) NOT NULL,
    "tevkifatTutari" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "toplamTutar" DECIMAL(18,2) NOT NULL,
    "muhasebeyeAktarildi" TIMESTAMP(3),
    "disSistemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "faturalar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sozlesmeler" (
    "id" UUID NOT NULL,
    "no" TEXT NOT NULL,
    "projeId" UUID NOT NULL,
    "cariId" UUID NOT NULL,
    "tip" "SozlesmeTipi" NOT NULL,
    "fiyatTipi" "FiyatTipi" NOT NULL DEFAULT 'BIRIM_FIYAT',
    "konu" TEXT NOT NULL,
    "imzaTarihi" DATE,
    "baslangic" DATE,
    "bitis" DATE,
    "sozlesmeBedeli" DECIMAL(18,2) NOT NULL,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "kdvOrani" DECIMAL(5,2) NOT NULL,
    "teminatOrani" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "avansMahsupOrani" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "stopajOrani" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "tevkifatOrani" TEXT,
    "fiyatFarkiVar" BOOLEAN NOT NULL DEFAULT false,
    "durum" "BelgeDurumu" NOT NULL DEFAULT 'TASLAK',
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "sozlesmeler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sozlesme_kalemleri" (
    "id" UUID NOT NULL,
    "sozlesmeId" UUID NOT NULL,
    "zeyilnameId" UUID,
    "siraNo" INTEGER NOT NULL,
    "pozNo" TEXT,
    "tanim" TEXT NOT NULL,
    "birim" "Birim" NOT NULL,
    "miktar" DECIMAL(18,3) NOT NULL,
    "birimFiyat" DECIMAL(18,2) NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,
    "kesifKalemiId" UUID,

    CONSTRAINT "sozlesme_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "zeyilnameler" (
    "id" UUID NOT NULL,
    "sozlesmeId" UUID NOT NULL,
    "no" INTEGER NOT NULL,
    "tarih" DATE NOT NULL,
    "konu" TEXT NOT NULL,
    "bedelFarki" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "yeniBitis" DATE,
    "aciklama" TEXT,

    CONSTRAINT "zeyilnameler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avanslar" (
    "id" UUID NOT NULL,
    "sozlesmeId" UUID NOT NULL,
    "yon" "AvansYonu" NOT NULL,
    "tarih" DATE NOT NULL,
    "tutar" DECIMAL(18,2) NOT NULL,
    "paraBirimi" "ParaBirimi" NOT NULL DEFAULT 'TRY',
    "aciklama" TEXT,

    CONSTRAINT "avanslar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "yesil_defter_kayitlari" (
    "id" UUID NOT NULL,
    "sozlesmeKalemiId" UUID NOT NULL,
    "imalatKaydiId" UUID,
    "tarih" DATE NOT NULL,
    "mahal" TEXT,
    "aciklama" TEXT,
    "adet" DECIMAL(18,3),
    "en" DECIMAL(18,3),
    "boy" DECIMAL(18,3),
    "yukseklik" DECIMAL(18,3),
    "miktar" DECIMAL(18,3) NOT NULL,
    "hakedisId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "yesil_defter_kayitlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hakedisler" (
    "id" UUID NOT NULL,
    "sozlesmeId" UUID NOT NULL,
    "no" INTEGER NOT NULL,
    "donemBaslangic" DATE NOT NULL,
    "donemBitis" DATE NOT NULL,
    "kumulatifIsTutari" DECIMAL(18,2) NOT NULL,
    "oncekiIsTutari" DECIMAL(18,2) NOT NULL,
    "buDonemIsTutari" DECIMAL(18,2) NOT NULL,
    "fiyatFarki" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "kdvTutari" DECIMAL(18,2) NOT NULL,
    "toplamKesinti" DECIMAL(18,2) NOT NULL,
    "odenecekNetTutar" DECIMAL(18,2) NOT NULL,
    "durum" "HakedisDurumu" NOT NULL DEFAULT 'TASLAK',
    "odemeTarihi" DATE,
    "muhasebeyeAktarildi" TIMESTAMP(3),
    "aciklama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hakedisler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hakedis_kalemleri" (
    "id" UUID NOT NULL,
    "hakedisId" UUID NOT NULL,
    "sozlesmeKalemiId" UUID NOT NULL,
    "oncekiMiktar" DECIMAL(18,3) NOT NULL,
    "buDonemMiktar" DECIMAL(18,3) NOT NULL,
    "kumulatifMiktar" DECIMAL(18,3) NOT NULL,
    "birimFiyat" DECIMAL(18,2) NOT NULL,
    "kumulatifTutar" DECIMAL(18,2) NOT NULL,
    "buDonemTutar" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "hakedis_kalemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hakedis_kesintileri" (
    "id" UUID NOT NULL,
    "hakedisId" UUID NOT NULL,
    "tip" "KesintiTipi" NOT NULL,
    "aciklama" TEXT,
    "oran" DECIMAL(5,2),
    "tutar" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "hakedis_kesintileri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aktiviteler" (
    "id" UUID NOT NULL,
    "projeId" UUID NOT NULL,
    "parentId" UUID,
    "kod" TEXT NOT NULL,
    "ad" TEXT NOT NULL,
    "kesifKalemiId" UUID,
    "planBaslangic" DATE NOT NULL,
    "planBitis" DATE NOT NULL,
    "sureGun" INTEGER NOT NULL,
    "gercekBaslangic" DATE,
    "gercekBitis" DATE,
    "agirlik" DECIMAL(9,6) NOT NULL DEFAULT 0,
    "siraNo" INTEGER NOT NULL,
    "disSistemId" TEXT,

    CONSTRAINT "aktiviteler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aktivite_bagimliliklari" (
    "oncekiId" UUID NOT NULL,
    "sonrakiId" UUID NOT NULL,
    "tip" "BagimlilikTipi" NOT NULL DEFAULT 'FS',
    "gecikmeGun" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "aktivite_bagimliliklari_pkey" PRIMARY KEY ("oncekiId","sonrakiId")
);

-- CreateTable
CREATE TABLE "ilerleme_kayitlari" (
    "id" UUID NOT NULL,
    "aktiviteId" UUID NOT NULL,
    "tarih" DATE NOT NULL,
    "fizikselYuzde" DECIMAL(5,2) NOT NULL,
    "aciklama" TEXT,
    "olusturanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ilerleme_kayitlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onay_rotalari" (
    "id" UUID NOT NULL,
    "ad" TEXT NOT NULL,
    "belgeTipi" "BelgeTipi" NOT NULL,
    "projeId" UUID,
    "minTutar" DECIMAL(18,2),
    "maxTutar" DECIMAL(18,2),
    "oncelik" INTEGER NOT NULL DEFAULT 0,
    "aktif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "onay_rotalari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onay_adimlari" (
    "id" UUID NOT NULL,
    "rotaId" UUID NOT NULL,
    "sira" INTEGER NOT NULL,
    "roleId" UUID,
    "userId" UUID,
    "limitTutar" DECIMAL(18,2),

    CONSTRAINT "onay_adimlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onay_talepleri" (
    "id" UUID NOT NULL,
    "belgeTipi" "BelgeTipi" NOT NULL,
    "belgeId" UUID NOT NULL,
    "rotaId" UUID NOT NULL,
    "tutar" DECIMAL(18,2),
    "mevcutSira" INTEGER NOT NULL DEFAULT 1,
    "durum" "BelgeDurumu" NOT NULL DEFAULT 'ONAYDA',
    "baslatanId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tamamlanma" TIMESTAMP(3),

    CONSTRAINT "onay_talepleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onay_islemleri" (
    "id" UUID NOT NULL,
    "onayTalebiId" UUID NOT NULL,
    "sira" INTEGER NOT NULL,
    "userId" UUID NOT NULL,
    "karar" "OnayKarari" NOT NULL,
    "aciklama" TEXT,
    "zaman" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "onay_islemleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_anahtarlari" (
    "id" UUID NOT NULL,
    "ad" TEXT NOT NULL,
    "anahtarHash" TEXT NOT NULL,
    "onEk" TEXT NOT NULL,
    "yetkiler" TEXT[],
    "sonKullanim" TIMESTAMP(3),
    "iptal" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_anahtarlari_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_abonelikleri" (
    "id" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "olaylar" TEXT[],
    "gizliAnahtar" TEXT NOT NULL,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_abonelikleri_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_teslimatlari" (
    "id" UUID NOT NULL,
    "abonelikId" UUID NOT NULL,
    "olay" TEXT NOT NULL,
    "veri" JSONB NOT NULL,
    "durum" "WebhookDurumu" NOT NULL DEFAULT 'BEKLIYOR',
    "denemeSayisi" INTEGER NOT NULL DEFAULT 0,
    "sonrakiDeneme" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sonYanit" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_teslimatlari_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "licenses_lisansAnahtari_key" ON "licenses"("lisansAnahtari");

-- CreateIndex
CREATE UNIQUE INDEX "roles_kod_key" ON "roles"("kod");

-- CreateIndex
CREATE UNIQUE INDEX "users_eposta_key" ON "users"("eposta");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_tokenHash_key" ON "sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "sessions_userId_revokedAt_idx" ON "sessions"("userId", "revokedAt");

-- CreateIndex
CREATE INDEX "sessions_revokedAt_sonAktivite_idx" ON "sessions"("revokedAt", "sonAktivite");

-- CreateIndex
CREATE UNIQUE INDEX "sync_mutasyonlari_istemciMutasyonId_key" ON "sync_mutasyonlari"("istemciMutasyonId");

-- CreateIndex
CREATE INDEX "sync_mutasyonlari_varlik_varlikId_idx" ON "sync_mutasyonlari"("varlik", "varlikId");

-- CreateIndex
CREATE INDEX "audit_logs_varlik_varlikId_idx" ON "audit_logs"("varlik", "varlikId");

-- CreateIndex
CREATE INDEX "audit_logs_zaman_idx" ON "audit_logs"("zaman");

-- CreateIndex
CREATE INDEX "dosyalar_varlik_varlikId_idx" ON "dosyalar"("varlik", "varlikId");

-- CreateIndex
CREATE UNIQUE INDEX "projeler_kod_key" ON "projeler"("kod");

-- CreateIndex
CREATE UNIQUE INDEX "cariler_kod_key" ON "cariler"("kod");

-- CreateIndex
CREATE UNIQUE INDEX "pozlar_kutuphaneId_pozNo_key" ON "pozlar"("kutuphaneId", "pozNo");

-- CreateIndex
CREATE UNIQUE INDEX "kesif_revizyonlari_kesifId_revizyonNo_key" ON "kesif_revizyonlari"("kesifId", "revizyonNo");

-- CreateIndex
CREATE INDEX "kesif_kalemleri_revizyonId_siraNo_idx" ON "kesif_kalemleri"("revizyonId", "siraNo");

-- CreateIndex
CREATE INDEX "maliyet_hareketleri_projeId_tarih_idx" ON "maliyet_hareketleri"("projeId", "tarih");

-- CreateIndex
CREATE INDEX "maliyet_hareketleri_kesifKalemiId_idx" ON "maliyet_hareketleri"("kesifKalemiId");

-- CreateIndex
CREATE UNIQUE INDEX "maliyet_hareketleri_kaynakTipi_kaynakId_bilesen_key" ON "maliyet_hareketleri"("kaynakTipi", "kaynakId", "bilesen");

-- CreateIndex
CREATE UNIQUE INDEX "meslekler_ad_key" ON "meslekler"("ad");

-- CreateIndex
CREATE UNIQUE INDEX "personeller_tcKimlikNo_key" ON "personeller"("tcKimlikNo");

-- CreateIndex
CREATE INDEX "puantajlar_projeId_tarih_idx" ON "puantajlar"("projeId", "tarih");

-- CreateIndex
CREATE UNIQUE INDEX "puantajlar_projeId_personelId_tarih_key" ON "puantajlar"("projeId", "personelId", "tarih");

-- CreateIndex
CREATE INDEX "beton_girisleri_projeId_tarih_idx" ON "beton_girisleri"("projeId", "tarih");

-- CreateIndex
CREATE INDEX "demir_girisleri_projeId_tarih_idx" ON "demir_girisleri"("projeId", "tarih");

-- CreateIndex
CREATE UNIQUE INDEX "demir_giris_kalemleri_demirGirisiId_cap_key" ON "demir_giris_kalemleri"("demirGirisiId", "cap");

-- CreateIndex
CREATE INDEX "duvar_malzeme_girisleri_projeId_tarih_idx" ON "duvar_malzeme_girisleri"("projeId", "tarih");

-- CreateIndex
CREATE INDEX "imalat_kayitlari_projeId_tarih_idx" ON "imalat_kayitlari"("projeId", "tarih");

-- CreateIndex
CREATE UNIQUE INDEX "gunluk_raporlar_projeId_tarih_key" ON "gunluk_raporlar"("projeId", "tarih");

-- CreateIndex
CREATE UNIQUE INDEX "malzeme_gruplari_ad_key" ON "malzeme_gruplari"("ad");

-- CreateIndex
CREATE UNIQUE INDEX "malzemeler_kod_key" ON "malzemeler"("kod");

-- CreateIndex
CREATE UNIQUE INDEX "depolar_kod_key" ON "depolar"("kod");

-- CreateIndex
CREATE INDEX "stok_hareketleri_depoId_malzemeId_tarih_idx" ON "stok_hareketleri"("depoId", "malzemeId", "tarih");

-- CreateIndex
CREATE INDEX "stok_hareketleri_kaynakTipi_kaynakId_idx" ON "stok_hareketleri"("kaynakTipi", "kaynakId");

-- CreateIndex
CREATE UNIQUE INDEX "satin_alma_talepleri_no_key" ON "satin_alma_talepleri"("no");

-- CreateIndex
CREATE UNIQUE INDEX "teklif_kalemleri_teklifId_talepKalemiId_key" ON "teklif_kalemleri"("teklifId", "talepKalemiId");

-- CreateIndex
CREATE UNIQUE INDEX "siparisler_no_key" ON "siparisler"("no");

-- CreateIndex
CREATE UNIQUE INDEX "siparisler_teklifId_key" ON "siparisler"("teklifId");

-- CreateIndex
CREATE UNIQUE INDEX "irsaliyeler_tedarikciId_irsaliyeNo_key" ON "irsaliyeler"("tedarikciId", "irsaliyeNo");

-- CreateIndex
CREATE UNIQUE INDEX "faturalar_ettn_key" ON "faturalar"("ettn");

-- CreateIndex
CREATE UNIQUE INDEX "faturalar_cariId_faturaNo_key" ON "faturalar"("cariId", "faturaNo");

-- CreateIndex
CREATE UNIQUE INDEX "sozlesmeler_no_key" ON "sozlesmeler"("no");

-- CreateIndex
CREATE UNIQUE INDEX "zeyilnameler_sozlesmeId_no_key" ON "zeyilnameler"("sozlesmeId", "no");

-- CreateIndex
CREATE INDEX "yesil_defter_kayitlari_sozlesmeKalemiId_tarih_idx" ON "yesil_defter_kayitlari"("sozlesmeKalemiId", "tarih");

-- CreateIndex
CREATE UNIQUE INDEX "hakedisler_sozlesmeId_no_key" ON "hakedisler"("sozlesmeId", "no");

-- CreateIndex
CREATE UNIQUE INDEX "hakedis_kalemleri_hakedisId_sozlesmeKalemiId_key" ON "hakedis_kalemleri"("hakedisId", "sozlesmeKalemiId");

-- CreateIndex
CREATE UNIQUE INDEX "aktiviteler_projeId_kod_key" ON "aktiviteler"("projeId", "kod");

-- CreateIndex
CREATE UNIQUE INDEX "ilerleme_kayitlari_aktiviteId_tarih_key" ON "ilerleme_kayitlari"("aktiviteId", "tarih");

-- CreateIndex
CREATE INDEX "onay_rotalari_belgeTipi_aktif_idx" ON "onay_rotalari"("belgeTipi", "aktif");

-- CreateIndex
CREATE UNIQUE INDEX "onay_adimlari_rotaId_sira_key" ON "onay_adimlari"("rotaId", "sira");

-- CreateIndex
CREATE INDEX "onay_talepleri_belgeTipi_belgeId_idx" ON "onay_talepleri"("belgeTipi", "belgeId");

-- CreateIndex
CREATE INDEX "onay_talepleri_durum_idx" ON "onay_talepleri"("durum");

-- CreateIndex
CREATE UNIQUE INDEX "api_anahtarlari_anahtarHash_key" ON "api_anahtarlari"("anahtarHash");

-- CreateIndex
CREATE INDEX "webhook_teslimatlari_durum_sonrakiDeneme_idx" ON "webhook_teslimatlari"("durum", "sonrakiDeneme");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_cihazId_fkey" FOREIGN KEY ("cihazId") REFERENCES "cihazlar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cihazlar" ADD CONSTRAINT "cihazlar_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_mutasyonlari" ADD CONSTRAINT "sync_mutasyonlari_cihazId_fkey" FOREIGN KEY ("cihazId") REFERENCES "cihazlar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projeler" ADD CONSTRAINT "projeler_isverenCariId_fkey" FOREIGN KEY ("isverenCariId") REFERENCES "cariler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proje_uyeleri" ADD CONSTRAINT "proje_uyeleri_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proje_uyeleri" ADD CONSTRAINT "proje_uyeleri_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proje_uyeleri" ADD CONSTRAINT "proje_uyeleri_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pozlar" ADD CONSTRAINT "pozlar_kutuphaneId_fkey" FOREIGN KEY ("kutuphaneId") REFERENCES "poz_kutuphaneleri"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kesifler" ADD CONSTRAINT "kesifler_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kesif_revizyonlari" ADD CONSTRAINT "kesif_revizyonlari_kesifId_fkey" FOREIGN KEY ("kesifId") REFERENCES "kesifler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kesif_kalemleri" ADD CONSTRAINT "kesif_kalemleri_revizyonId_fkey" FOREIGN KEY ("revizyonId") REFERENCES "kesif_revizyonlari"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kesif_kalemleri" ADD CONSTRAINT "kesif_kalemleri_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "kesif_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kesif_kalemleri" ADD CONSTRAINT "kesif_kalemleri_pozId_fkey" FOREIGN KEY ("pozId") REFERENCES "pozlar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maliyet_hareketleri" ADD CONSTRAINT "maliyet_hareketleri_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maliyet_hareketleri" ADD CONSTRAINT "maliyet_hareketleri_kesifKalemiId_fkey" FOREIGN KEY ("kesifKalemiId") REFERENCES "kesif_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "personeller" ADD CONSTRAINT "personeller_meslekId_fkey" FOREIGN KEY ("meslekId") REFERENCES "meslekler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "personeller" ADD CONSTRAINT "personeller_taseronCariId_fkey" FOREIGN KEY ("taseronCariId") REFERENCES "cariler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "puantajlar" ADD CONSTRAINT "puantajlar_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "puantajlar" ADD CONSTRAINT "puantajlar_personelId_fkey" FOREIGN KEY ("personelId") REFERENCES "personeller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "puantajlar" ADD CONSTRAINT "puantajlar_kesifKalemiId_fkey" FOREIGN KEY ("kesifKalemiId") REFERENCES "kesif_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "beton_girisleri" ADD CONSTRAINT "beton_girisleri_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "beton_girisleri" ADD CONSTRAINT "beton_girisleri_tedarikciId_fkey" FOREIGN KEY ("tedarikciId") REFERENCES "cariler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "beton_girisleri" ADD CONSTRAINT "beton_girisleri_kesifKalemiId_fkey" FOREIGN KEY ("kesifKalemiId") REFERENCES "kesif_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demir_girisleri" ADD CONSTRAINT "demir_girisleri_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demir_girisleri" ADD CONSTRAINT "demir_girisleri_tedarikciId_fkey" FOREIGN KEY ("tedarikciId") REFERENCES "cariler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demir_girisleri" ADD CONSTRAINT "demir_girisleri_depoId_fkey" FOREIGN KEY ("depoId") REFERENCES "depolar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demir_giris_kalemleri" ADD CONSTRAINT "demir_giris_kalemleri_demirGirisiId_fkey" FOREIGN KEY ("demirGirisiId") REFERENCES "demir_girisleri"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duvar_malzeme_girisleri" ADD CONSTRAINT "duvar_malzeme_girisleri_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duvar_malzeme_girisleri" ADD CONSTRAINT "duvar_malzeme_girisleri_tedarikciId_fkey" FOREIGN KEY ("tedarikciId") REFERENCES "cariler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duvar_malzeme_girisleri" ADD CONSTRAINT "duvar_malzeme_girisleri_malzemeId_fkey" FOREIGN KEY ("malzemeId") REFERENCES "malzemeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duvar_malzeme_girisleri" ADD CONSTRAINT "duvar_malzeme_girisleri_depoId_fkey" FOREIGN KEY ("depoId") REFERENCES "depolar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imalat_kayitlari" ADD CONSTRAINT "imalat_kayitlari_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imalat_kayitlari" ADD CONSTRAINT "imalat_kayitlari_kesifKalemiId_fkey" FOREIGN KEY ("kesifKalemiId") REFERENCES "kesif_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imalat_kayitlari" ADD CONSTRAINT "imalat_kayitlari_sozlesmeKalemiId_fkey" FOREIGN KEY ("sozlesmeKalemiId") REFERENCES "sozlesme_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imalat_kayitlari" ADD CONSTRAINT "imalat_kayitlari_taseronCariId_fkey" FOREIGN KEY ("taseronCariId") REFERENCES "cariler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imalat_kayitlari" ADD CONSTRAINT "imalat_kayitlari_malzemeId_fkey" FOREIGN KEY ("malzemeId") REFERENCES "malzemeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gunluk_raporlar" ADD CONSTRAINT "gunluk_raporlar_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gunluk_raporlar" ADD CONSTRAINT "gunluk_raporlar_hazirlayanId_fkey" FOREIGN KEY ("hazirlayanId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "malzeme_gruplari" ADD CONSTRAINT "malzeme_gruplari_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "malzeme_gruplari"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "malzemeler" ADD CONSTRAINT "malzemeler_grupId_fkey" FOREIGN KEY ("grupId") REFERENCES "malzeme_gruplari"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "depolar" ADD CONSTRAINT "depolar_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stok_hareketleri" ADD CONSTRAINT "stok_hareketleri_depoId_fkey" FOREIGN KEY ("depoId") REFERENCES "depolar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stok_hareketleri" ADD CONSTRAINT "stok_hareketleri_malzemeId_fkey" FOREIGN KEY ("malzemeId") REFERENCES "malzemeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stok_hareketleri" ADD CONSTRAINT "stok_hareketleri_kesifKalemiId_fkey" FOREIGN KEY ("kesifKalemiId") REFERENCES "kesif_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "satin_alma_talepleri" ADD CONSTRAINT "satin_alma_talepleri_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "talep_kalemleri" ADD CONSTRAINT "talep_kalemleri_talepId_fkey" FOREIGN KEY ("talepId") REFERENCES "satin_alma_talepleri"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "talep_kalemleri" ADD CONSTRAINT "talep_kalemleri_malzemeId_fkey" FOREIGN KEY ("malzemeId") REFERENCES "malzemeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teklifler" ADD CONSTRAINT "teklifler_talepId_fkey" FOREIGN KEY ("talepId") REFERENCES "satin_alma_talepleri"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teklifler" ADD CONSTRAINT "teklifler_tedarikciId_fkey" FOREIGN KEY ("tedarikciId") REFERENCES "cariler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teklif_kalemleri" ADD CONSTRAINT "teklif_kalemleri_teklifId_fkey" FOREIGN KEY ("teklifId") REFERENCES "teklifler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teklif_kalemleri" ADD CONSTRAINT "teklif_kalemleri_talepKalemiId_fkey" FOREIGN KEY ("talepKalemiId") REFERENCES "talep_kalemleri"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teklif_kalemleri" ADD CONSTRAINT "teklif_kalemleri_malzemeId_fkey" FOREIGN KEY ("malzemeId") REFERENCES "malzemeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siparisler" ADD CONSTRAINT "siparisler_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siparisler" ADD CONSTRAINT "siparisler_tedarikciId_fkey" FOREIGN KEY ("tedarikciId") REFERENCES "cariler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siparisler" ADD CONSTRAINT "siparisler_talepId_fkey" FOREIGN KEY ("talepId") REFERENCES "satin_alma_talepleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siparisler" ADD CONSTRAINT "siparisler_teklifId_fkey" FOREIGN KEY ("teklifId") REFERENCES "teklifler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siparis_kalemleri" ADD CONSTRAINT "siparis_kalemleri_siparisId_fkey" FOREIGN KEY ("siparisId") REFERENCES "siparisler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siparis_kalemleri" ADD CONSTRAINT "siparis_kalemleri_malzemeId_fkey" FOREIGN KEY ("malzemeId") REFERENCES "malzemeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "irsaliyeler" ADD CONSTRAINT "irsaliyeler_tedarikciId_fkey" FOREIGN KEY ("tedarikciId") REFERENCES "cariler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "irsaliyeler" ADD CONSTRAINT "irsaliyeler_siparisId_fkey" FOREIGN KEY ("siparisId") REFERENCES "siparisler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "irsaliyeler" ADD CONSTRAINT "irsaliyeler_depoId_fkey" FOREIGN KEY ("depoId") REFERENCES "depolar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "irsaliye_kalemleri" ADD CONSTRAINT "irsaliye_kalemleri_irsaliyeId_fkey" FOREIGN KEY ("irsaliyeId") REFERENCES "irsaliyeler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "irsaliye_kalemleri" ADD CONSTRAINT "irsaliye_kalemleri_siparisKalemiId_fkey" FOREIGN KEY ("siparisKalemiId") REFERENCES "siparis_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "irsaliye_kalemleri" ADD CONSTRAINT "irsaliye_kalemleri_malzemeId_fkey" FOREIGN KEY ("malzemeId") REFERENCES "malzemeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faturalar" ADD CONSTRAINT "faturalar_cariId_fkey" FOREIGN KEY ("cariId") REFERENCES "cariler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faturalar" ADD CONSTRAINT "faturalar_irsaliyeId_fkey" FOREIGN KEY ("irsaliyeId") REFERENCES "irsaliyeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sozlesmeler" ADD CONSTRAINT "sozlesmeler_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sozlesmeler" ADD CONSTRAINT "sozlesmeler_cariId_fkey" FOREIGN KEY ("cariId") REFERENCES "cariler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sozlesme_kalemleri" ADD CONSTRAINT "sozlesme_kalemleri_sozlesmeId_fkey" FOREIGN KEY ("sozlesmeId") REFERENCES "sozlesmeler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sozlesme_kalemleri" ADD CONSTRAINT "sozlesme_kalemleri_zeyilnameId_fkey" FOREIGN KEY ("zeyilnameId") REFERENCES "zeyilnameler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sozlesme_kalemleri" ADD CONSTRAINT "sozlesme_kalemleri_kesifKalemiId_fkey" FOREIGN KEY ("kesifKalemiId") REFERENCES "kesif_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "zeyilnameler" ADD CONSTRAINT "zeyilnameler_sozlesmeId_fkey" FOREIGN KEY ("sozlesmeId") REFERENCES "sozlesmeler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avanslar" ADD CONSTRAINT "avanslar_sozlesmeId_fkey" FOREIGN KEY ("sozlesmeId") REFERENCES "sozlesmeler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "yesil_defter_kayitlari" ADD CONSTRAINT "yesil_defter_kayitlari_sozlesmeKalemiId_fkey" FOREIGN KEY ("sozlesmeKalemiId") REFERENCES "sozlesme_kalemleri"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "yesil_defter_kayitlari" ADD CONSTRAINT "yesil_defter_kayitlari_imalatKaydiId_fkey" FOREIGN KEY ("imalatKaydiId") REFERENCES "imalat_kayitlari"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "yesil_defter_kayitlari" ADD CONSTRAINT "yesil_defter_kayitlari_hakedisId_fkey" FOREIGN KEY ("hakedisId") REFERENCES "hakedisler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hakedisler" ADD CONSTRAINT "hakedisler_sozlesmeId_fkey" FOREIGN KEY ("sozlesmeId") REFERENCES "sozlesmeler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hakedis_kalemleri" ADD CONSTRAINT "hakedis_kalemleri_hakedisId_fkey" FOREIGN KEY ("hakedisId") REFERENCES "hakedisler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hakedis_kalemleri" ADD CONSTRAINT "hakedis_kalemleri_sozlesmeKalemiId_fkey" FOREIGN KEY ("sozlesmeKalemiId") REFERENCES "sozlesme_kalemleri"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hakedis_kesintileri" ADD CONSTRAINT "hakedis_kesintileri_hakedisId_fkey" FOREIGN KEY ("hakedisId") REFERENCES "hakedisler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aktiviteler" ADD CONSTRAINT "aktiviteler_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aktiviteler" ADD CONSTRAINT "aktiviteler_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "aktiviteler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aktiviteler" ADD CONSTRAINT "aktiviteler_kesifKalemiId_fkey" FOREIGN KEY ("kesifKalemiId") REFERENCES "kesif_kalemleri"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aktivite_bagimliliklari" ADD CONSTRAINT "aktivite_bagimliliklari_oncekiId_fkey" FOREIGN KEY ("oncekiId") REFERENCES "aktiviteler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aktivite_bagimliliklari" ADD CONSTRAINT "aktivite_bagimliliklari_sonrakiId_fkey" FOREIGN KEY ("sonrakiId") REFERENCES "aktiviteler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ilerleme_kayitlari" ADD CONSTRAINT "ilerleme_kayitlari_aktiviteId_fkey" FOREIGN KEY ("aktiviteId") REFERENCES "aktiviteler"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onay_rotalari" ADD CONSTRAINT "onay_rotalari_projeId_fkey" FOREIGN KEY ("projeId") REFERENCES "projeler"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onay_adimlari" ADD CONSTRAINT "onay_adimlari_rotaId_fkey" FOREIGN KEY ("rotaId") REFERENCES "onay_rotalari"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onay_adimlari" ADD CONSTRAINT "onay_adimlari_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onay_adimlari" ADD CONSTRAINT "onay_adimlari_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onay_talepleri" ADD CONSTRAINT "onay_talepleri_rotaId_fkey" FOREIGN KEY ("rotaId") REFERENCES "onay_rotalari"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onay_islemleri" ADD CONSTRAINT "onay_islemleri_onayTalebiId_fkey" FOREIGN KEY ("onayTalebiId") REFERENCES "onay_talepleri"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onay_islemleri" ADD CONSTRAINT "onay_islemleri_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_teslimatlari" ADD CONSTRAINT "webhook_teslimatlari_abonelikId_fkey" FOREIGN KEY ("abonelikId") REFERENCES "webhook_abonelikleri"("id") ON DELETE CASCADE ON UPDATE CASCADE;
