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

  "onay-kurali:yonet": "Onay kurallarını (kim, hangi tutara kadar) düzenle",

  // Ana veriler
  "proje:tumunu-gor": "Üye olmadığı projeler dahil tüm projeleri gör",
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

  // Teklif & maliyetlendirme (Faz 2)
  "teklif:goruntule": "Teklifleri ve dolaylı maliyetleri görüntüle",
  "teklif:yonet": "Teklif hazırla, dolaylı maliyet planı düzenle",
  "teklif:sonuclandir": "Teklifi gönderildi / kabul / red olarak işaretle",

  // Proje yaşam döngüsü ve dokümanlar
  "asama:yonet": "Proje aşamalarını güncelle (yer teslimi, SGK, kabul ...)",
  "dokuman:goruntule": "Proje dokümanlarını görüntüle ve indir",
  "dokuman:yonet": "Doküman yükle ve sil",

  // İK (Faz 3)
  "ik:yonet": "Personel özlük, SGK ve İSG takibi",
  "bordro:yonet": "Bordro hesaplama ve onay (ücret bilgileri)",
  "sozlesme:incele": "Sözleşme taslaklarını incele ve görüş ver",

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
  "sozlesme:goruntule": "Sözleşmeleri, yeşil defteri ve hakedişleri görüntüle",
  "sozlesme:yonet": "Sözleşme, zeyilname ve avans oluştur / düzenle",
  "hakedis:hazirla": "Yeşil defter (metraj) gir ve hakediş hazırla",
  "hakedis:onayla": "Hakediş onayla",
  "finans:goruntule": "Banka, kasa, cari bakiyeleri ve nakit akışını görüntüle",
  "finans:yonet": "Ödeme/tahsilat, fatura, çek-senet ve teminat mektubu gir",
  "satis:goruntule": "Daire/dükkân satış tablosu, alıcılar ve alacakları görüntüle",
  "satis:yonet": "Bağımsız bölüm tanımla, satış/rezervasyon yap, ödeme planı ve tahsilat gir",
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
  | "MUHASEBE"
  | "IK"
  | "GENEL_MUDUR";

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
      "teklif:goruntule", "teklif:yonet", "teklif:sonuclandir", "asama:yonet", "dokuman:goruntule", "dokuman:yonet", "sozlesme:incele",
      "sozlesme:goruntule", "sozlesme:yonet", "finans:goruntule", "satis:goruntule",
    ],
  },
  SANTIYE_SEFI: {
    ad: "Şantiye Şefi",
    yetkiler: [
      "proje:goruntule", "cari:goruntule", "poz:goruntule", "kesif:goruntule",
      "fiyat:goruntule", "personel:yonet", "saha:giris", "saha:kilitli-duzenle", "saha:sil",
      "gunluk-rapor:yonet", "satinalma:talep", "depo:yonet", "hakedis:hazirla",
      "asama:yonet", "dokuman:goruntule", "dokuman:yonet", "sozlesme:goruntule",
    ],
  },
  SAHA_MUHENDISI: {
    ad: "Saha Mühendisi",
    yetkiler: [
      "proje:goruntule", "cari:goruntule", "poz:goruntule", "kesif:goruntule",
      "saha:giris", "gunluk-rapor:yonet", "satinalma:talep", "dokuman:goruntule",
    ],
  },
  SATIN_ALMA: {
    ad: "Satın Alma Uzmanı",
    yetkiler: [
      "proje:goruntule", "cari:goruntule", "cari:yonet", "poz:goruntule",
      "fiyat:goruntule", "satinalma:talep", "satinalma:yonet", "depo:yonet", "dokuman:goruntule",
    ],
  },
  MUHASEBE: {
    ad: "Muhasebe",
    yetkiler: [
      "proje:goruntule", "cari:goruntule", "cari:yonet", "poz:goruntule", "kesif:goruntule",
      "fiyat:goruntule", "hakedis:hazirla", "muhasebe:aktar", "audit:goruntule",
      "teklif:goruntule", "dokuman:goruntule", "dokuman:yonet", "sozlesme:incele", "sozlesme:goruntule",
      "finans:goruntule", "finans:yonet", "satis:goruntule", "satis:yonet", "bordro:yonet",
    ],
  },
  GENEL_MUDUR: {
    ad: "Genel Müdür / Firma Sahibi",
    yetkiler: [
      "proje:tumunu-gor", "proje:goruntule", "cari:goruntule", "poz:goruntule", "kesif:goruntule", "kesif:onayla", "fiyat:goruntule",
      "teklif:goruntule", "teklif:sonuclandir", "satinalma:talep", "satinalma:yonet", "hakedis:onayla", "dokuman:goruntule", "audit:goruntule",
      "sozlesme:goruntule", "sozlesme:yonet", "finans:goruntule", "finans:yonet", "satis:goruntule", "satis:yonet", "bordro:yonet",
    ],
  },
  IK: {
    ad: "İnsan Kaynakları",
    yetkiler: ["proje:goruntule", "personel:yonet", "ik:yonet", "sozlesme:incele", "dokuman:goruntule", "dokuman:yonet", "asama:yonet", "bordro:yonet"],
  },
};

/**
 * Bir sürümde eklenen yetkiler: seed çalışınca mevcut sistem rollerine (varsayılanlarında
 * varsa) eklenir. Müşterinin rolden kaldırdığı ESKİ yetkiler geri eklenmez.
 */
export const SURUM_YETKI_EKLERI: Record<string, Yetki[]> = {
  "faz5f": ["bordro:yonet"],
  "faz5d": ["satis:goruntule", "satis:yonet"],
  "faz4b": ["finans:goruntule", "finans:yonet"],
  "faz3d": ["sozlesme:goruntule", "sozlesme:yonet"],
  "faz3c": ["onay-kurali:yonet", "proje:tumunu-gor"],
  "faz2": ["teklif:goruntule", "teklif:yonet", "teklif:sonuclandir", "asama:yonet", "dokuman:goruntule", "dokuman:yonet", "ik:yonet", "sozlesme:incele"],
};
