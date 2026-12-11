import type { AsamaDurumu, AsamaGrubu, BelgeDurumu, CariTipi, DolayliHesapTipi, DolayliKategori, MaliyetAsamasi, ProjeDurumu, TeklifDurumu } from "@prisma/client";

type Renk = "gri" | "yesil" | "sari" | "kirmizi" | "mavi" | "turuncu";

export const PROJE_DURUM: Record<ProjeDurumu, { ad: string; renk: "gri" | "yesil" | "sari" | "kirmizi" | "mavi" }> = {
  TEKLIF: { ad: "Teklif Aşamasında", renk: "mavi" },
  SOZLESME_ASAMASI: { ad: "Sözleşme Sürecinde", renk: "sari" },
  DEVAM_EDIYOR: { ad: "Devam Ediyor", renk: "yesil" },
  DURDURULDU: { ad: "Durduruldu", renk: "sari" },
  TAMAMLANDI: { ad: "Tamamlandı", renk: "gri" },
  IPTAL: { ad: "İptal", renk: "kirmizi" },
};

export const BELGE_DURUM: Record<BelgeDurumu, { ad: string; renk: "gri" | "yesil" | "sari" | "kirmizi" | "mavi" }> = {
  TASLAK: { ad: "Taslak", renk: "gri" },
  ONAYDA: { ad: "Onayda", renk: "sari" },
  ONAYLANDI: { ad: "Onaylandı", renk: "yesil" },
  REDDEDILDI: { ad: "Reddedildi", renk: "kirmizi" },
  IPTAL: { ad: "İptal", renk: "gri" },
};

export const CARI_TIP: Record<CariTipi, string> = { TEDARIKCI: "Tedarikçi", TASERON: "Taşeron", ISVEREN: "İşveren", MUSTERI: "Müşteri (alıcı)", DIGER: "Diğer" };

export const tarihTR = (t: Date | null | undefined) => (t ? t.toLocaleDateString("tr-TR", { timeZone: "UTC" }) : "—");
export const zamanTR = (t: Date | null | undefined) => (t ? t.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" }) : "—");
export const tarihInput = (t: Date | null | undefined) => (t ? t.toISOString().slice(0, 10) : "");

export const TEKLIF_DURUM: Record<TeklifDurumu, { ad: string; renk: Renk }> = {
  TASLAK: { ad: "Taslak", renk: "gri" },
  GONDERILDI: { ad: "İşverende", renk: "mavi" },
  KABUL: { ad: "Kabul edildi", renk: "yesil" },
  RED: { ad: "Reddedildi", renk: "kirmizi" },
  REVIZE_EDILDI: { ad: "Fiyat revizyonu istendi", renk: "sari" },
  IPTAL: { ad: "İptal", renk: "gri" },
};

export const MALIYET_ASAMASI: Record<MaliyetAsamasi, { ad: string; renk: Renk }> = {
  TEKLIF: { ad: "Teklif maliyeti", renk: "mavi" },
  UYGULAMA: { ad: "Uygulama bütçesi", renk: "turuncu" },
};

export const DOLAYLI_KATEGORI: Record<DolayliKategori, string> = {
  SANTIYE_PERSONELI: "Şantiye personeli",
  SANTIYE_KURULUM: "Şantiye kurulumu",
  ENERJI_SU_ILETISIM: "Enerji, su, iletişim",
  ARAC_MAKINE_KIRA: "Araç / makine kirası",
  SIGORTA: "Sigorta",
  TEMINAT_FINANSMAN: "Teminat ve finansman",
  RESMI_GIDERLER: "Resmi giderler (harç, ruhsat, damga)",
  ISG: "İş sağlığı ve güvenliği",
  GENEL_MERKEZ_PAYI: "Genel merkez payı",
  DIGER: "Diğer",
};

export const DOLAYLI_HESAP: Record<DolayliHesapTipi, string> = { AYLIK: "Aylık × süre", GOTURU: "Götürü tutar", ORAN: "Doğrudan maliyetin %'si" };

export const ASAMA_GRUBU: Record<AsamaGrubu, string> = { SOZLESME_SURECI: "Sözleşme Süreci", INSAAT_SURECI: "İnşaat Süreci", KAPANIS: "Proje Kapanışı" };

export const ASAMA_DURUM: Record<AsamaDurumu, { ad: string; renk: Renk }> = {
  BEKLIYOR: { ad: "Bekliyor", renk: "gri" },
  DEVAM_EDIYOR: { ad: "Devam ediyor", renk: "sari" },
  TAMAMLANDI: { ad: "Tamamlandı", renk: "yesil" },
  GEREKMIYOR: { ad: "Gerekmiyor", renk: "gri" },
};
