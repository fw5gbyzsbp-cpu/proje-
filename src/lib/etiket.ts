import type { BelgeDurumu, CariTipi, ProjeDurumu } from "@prisma/client";

export const PROJE_DURUM: Record<ProjeDurumu, { ad: string; renk: "gri" | "yesil" | "sari" | "kirmizi" | "mavi" }> = {
  TEKLIF: { ad: "Teklif", renk: "mavi" },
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

export const CARI_TIP: Record<CariTipi, string> = { TEDARIKCI: "Tedarikçi", TASERON: "Taşeron", ISVEREN: "İşveren", DIGER: "Diğer" };

export const tarihTR = (t: Date | null | undefined) => (t ? t.toLocaleDateString("tr-TR", { timeZone: "UTC" }) : "—");
export const zamanTR = (t: Date | null | undefined) => (t ? t.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" }) : "—");
export const tarihInput = (t: Date | null | undefined) => (t ? t.toISOString().slice(0, 10) : "");
