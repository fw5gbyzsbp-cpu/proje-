import "server-only";
import type { BelgeTuru, IzinTuru } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { bugunUTC, kalanGun, tamYil, toplamYillikHak } from "./hesap";

export const BELGE_TURU: Record<BelgeTuru, string> = {
  ISG_EGITIMI: "İSG eğitimi", SAGLIK_RAPORU: "Sağlık raporu", MESLEKI_YETERLILIK: "Mesleki yeterlilik", OPERATOR_BELGESI: "Operatör belgesi",
  EHLIYET: "Ehliyet", KIMLIK: "Kimlik", DIPLOMA: "Diploma", DIGER: "Diğer",
};
export const IZIN_TURU: Record<IzinTuru, string> = {
  YILLIK: "Yıllık izin", MAZERET: "Mazeret izni", UCRETSIZ: "Ücretsiz izin", RAPOR: "Raporlu (istirahat)", DOGUM: "Doğum izni",
  EVLILIK: "Evlilik izni", OLUM: "Ölüm izni", DIGER: "Diğer",
};
/** Belge süresi bu kadar gün içinde dolacaksa uyarı */
export const BELGE_UYARI_GUN = 30;

export function belgeDurumu(bitis: Date | null, bugun = bugunUTC()) {
  if (!bitis) return { kalan: null, renk: "gri" as const, ad: "Süresiz" };
  const k = kalanGun(bitis, bugun);
  if (k < 0) return { kalan: k, renk: "kirmizi" as const, ad: `${-k} gün geçti` };
  if (k <= BELGE_UYARI_GUN) return { kalan: k, renk: "sari" as const, ad: `${k} gün kaldı` };
  return { kalan: k, renk: "yesil" as const, ad: "Geçerli" };
}

/** Yıllık izin bakiyesi: hak edilen – kullanılan (onaylı) – bekleyen (onayda/taslak) */
export async function izinBakiyesi(personelId: string) {
  const p = await prisma.personel.findUniqueOrThrow({ where: { id: personelId }, select: { iseGiris: true, dogumTarihi: true } });
  const bugun = bugunUTC();
  const izinler = await prisma.izinKaydi.findMany({ where: { personelId, tur: "YILLIK", durum: { in: ["TASLAK", "ONAYDA", "ONAYLANDI"] } }, select: { gun: true, durum: true } });
  const kullanilan = izinler.filter((i) => i.durum === "ONAYLANDI").reduce((t, i) => t + Number(i.gun), 0);
  const bekleyen = izinler.filter((i) => i.durum !== "ONAYLANDI").reduce((t, i) => t + Number(i.gun), 0);
  const hak = toplamYillikHak(p.iseGiris, bugun, p.dogumTarihi);
  const kidem = p.iseGiris ? tamYil(p.iseGiris, bugun) : 0;
  return { hak, kullanilan, bekleyen, kalan: hak - kullanilan, kidem };
}

/** İK özeti: belge uyarıları, izinler, SGK eksikleri, kapanışlar */
export async function ikOzeti() {
  const bugun = bugunUTC();
  const sinir = new Date(bugun.getTime() + BELGE_UYARI_GUN * 86_400_000);
  const aktif = { deletedAt: null, aktif: true };
  const [kadrolu, taseron, belgeler, bekleyenIzin, izinde, sgkEksik, kapanislar] = await Promise.all([
    prisma.personel.count({ where: { ...aktif, taseronCariId: null } }),
    prisma.personel.count({ where: { ...aktif, taseronCariId: { not: null } } }),
    prisma.personelBelgesi.findMany({
      where: { gecerlilikBitis: { lte: sinir }, personel: aktif },
      include: { personel: { select: { id: true, adSoyad: true, taseron: { select: { unvan: true } } } } },
      orderBy: { gecerlilikBitis: "asc" }, take: 200,
    }),
    prisma.izinKaydi.findMany({ where: { durum: { in: ["TASLAK", "ONAYDA"] }, personel: { deletedAt: null } }, include: { personel: { select: { id: true, adSoyad: true } } }, orderBy: { baslangic: "asc" } }),
    prisma.izinKaydi.findMany({ where: { durum: "ONAYLANDI", baslangic: { lte: bugun }, bitis: { gte: bugun }, personel: { deletedAt: null } }, include: { personel: { select: { id: true, adSoyad: true } } }, orderBy: { bitis: "asc" } }),
    prisma.personel.findMany({ where: { ...aktif, taseronCariId: null, OR: [{ sgkGirisTarihi: null }, { tcKimlikNo: null }] }, select: { id: true, adSoyad: true, sgkGirisTarihi: true, tcKimlikNo: true }, orderBy: { adSoyad: "asc" } }),
    prisma.aylikPuantajKapanisi.findMany({ include: { proje: { select: { id: true, kod: true, ad: true } } }, orderBy: [{ yil: "desc" }, { ay: "desc" }], take: 24 }),
  ]);
  return {
    kadrolu, taseron, belgeler, bekleyenIzin, izinde, sgkEksik, kapanislar,
    gecmisBelge: belgeler.filter((b) => b.gecerlilikBitis! < bugun).length,
    yaklasanBelge: belgeler.filter((b) => b.gecerlilikBitis! >= bugun).length,
  };
}
