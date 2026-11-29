/**
 * Yetki kataloğu — "modul:islem". Roller bu listeden yetki alır.
 * Yeni yetki eklemek için buraya ekleyip seed'i (veya rol ekranını) güncellemek yeterlidir.
 */
export const YETKILER = {
  // Yönetim
  "kullanici:yonet": "Kullanıcı ekle / düzenle / pasifleştir",
  "rol:yonet": "Rol ve yetki tanımla",
  "lisans:yonet": "Lisans yükle ve görüntüle",
  "oturum:yonet": "Aktif oturumları gör ve kapat",
  "ayar:yonet": "Şirket ayarları ve antet",
  "audit:goruntule": "Değişiklik geçmişini görüntüle",

  // Ana veriler
  "proje:goruntule": "Projeleri görüntüle",
  "proje:yonet": "Proje oluştur / düzenle / üye ata",
  "cari:goruntule": "Carileri görüntüle",
  "cari:yonet": "Cari kartı oluştur / düzenle",
  "poz:goruntule": "Poz kütüphanesini görüntüle",
  "poz:yonet": "Poz ekle / düzenle / içe aktar",

  // Keşif & bütçe
  "kesif:goruntule": "Keşif ve bütçeyi görüntüle",
  "kesif:yonet": "Keşif / revizyon / kalem düzenle",
  "kesif:onayla": "Keşif revizyonunu onayla ve geçerli bütçe yap",

  // Fiyat görünürlüğü (saha mühendisi varsayılan olarak göremez)
  "fiyat:goruntule": "Birim fiyat ve tutarları görüntüle",

  // Saha (Faz 2)
  "personel:yonet": "Personel kartları ve ücretler",
  "saha:giris": "Puantaj / beton / demir / bims / imalat girişi",
  "saha:kilitli-duzenle": "Kilitlenmiş (eski tarihli) saha kaydını düzenle",
  "saha:sil": "Saha kaydı sil",
  "gunluk-rapor:yonet": "Günlük rapor hazırla",

  // Satın alma, hakediş, muhasebe (Faz 4-5)
  "satinalma:talep": "Satın alma talebi oluştur",
  "satinalma:yonet": "Teklif topla, sipariş ver",
  "depo:yonet": "Depo ve stok hareketleri",
  "hakedis:hazirla": "Hakediş hazırla",
  "hakedis:onayla": "Hakediş onayla",
  "muhasebe:aktar": "Muhasebe aktarımı ve API anahtarları",
} as const;

export type Yetki = keyof typeof YETKILER;
export const TUM_YETKILER = Object.keys(YETKILER) as Yetki[];

export type SistemRolKodu =
  | "ADMIN"
  | "PROJE_MUDURU"
  | "SANTIYE_SEFI"
  | "SAHA_MUHENDISI"
  | "SATIN_ALMA"
  | "MUHASEBE";

export const SISTEM_ROLLERI: Record<SistemRolKodu, { ad: string; yetkiler: Yetki[] }> = {
  ADMIN: { ad: "Yönetici (Admin)", yetkiler: TUM_YETKILER },
  PROJE_MUDURU: {
    ad: "Proje Müdürü",
    yetkiler: [
      "proje:goruntule", "proje:yonet", "cari:goruntule", "cari:yonet",
      "poz:goruntule", "poz:yonet", "kesif:goruntule", "kesif:yonet", "kesif:onayla",
      "fiyat:goruntule", "personel:yonet", "saha:giris", "saha:kilitli-duzenle", "saha:sil",
      "gunluk-rapor:yonet", "satinalma:talep", "satinalma:yonet", "depo:yonet",
      "hakedis:hazirla", "hakedis:onayla", "audit:goruntule",
    ],
  },
  SANTIYE_SEFI: {
    ad: "Şantiye Şefi",
    yetkiler: [
      "proje:goruntule", "cari:goruntule", "poz:goruntule", "kesif:goruntule",
      "fiyat:goruntule", "personel:yonet", "saha:giris", "saha:kilitli-duzenle", "saha:sil",
      "gunluk-rapor:yonet", "satinalma:talep", "depo:yonet", "hakedis:hazirla",
    ],
  },
  SAHA_MUHENDISI: {
    ad: "Saha Mühendisi",
    yetkiler: [
      "proje:goruntule", "cari:goruntule", "poz:goruntule", "kesif:goruntule",
      "saha:giris", "gunluk-rapor:yonet", "satinalma:talep",
    ],
  },
  SATIN_ALMA: {
    ad: "Satın Alma Uzmanı",
    yetkiler: [
      "proje:goruntule", "cari:goruntule", "cari:yonet", "poz:goruntule",
      "fiyat:goruntule", "satinalma:talep", "satinalma:yonet", "depo:yonet",
    ],
  },
  MUHASEBE: {
    ad: "Muhasebe",
    yetkiler: [
      "proje:goruntule", "cari:goruntule", "cari:yonet", "poz:goruntule", "kesif:goruntule",
      "fiyat:goruntule", "hakedis:hazirla", "muhasebe:aktar", "audit:goruntule",
    ],
  },
};
