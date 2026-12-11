import "server-only";
import { prisma } from "@/lib/prisma";
import { VARSAYILAN_KODLAR, fisUret, type FaturaGirdi, type HareketGirdi, type HesapKodlari } from "./fis";

export type Aralik = { bas: Date; bit: Date; sadeceYeni: boolean };

/** URL parametrelerinden tarih aralığı (varsayılan: bu ay) ve hesap kodları */
export function parametreler(sp: Record<string, string | undefined>) {
  const bugun = new Date();
  const ayBasi = new Date(Date.UTC(bugun.getUTCFullYear(), bugun.getUTCMonth(), 1));
  const tarih = (s: string | undefined, v: Date) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : v);
  const bas = tarih(sp.bas, ayBasi);
  const bit = tarih(sp.bit, new Date(Date.UTC(bugun.getUTCFullYear(), bugun.getUTCMonth() + 1, 0)));
  const kodlar = { ...VARSAYILAN_KODLAR } as HesapKodlari;
  for (const k of Object.keys(VARSAYILAN_KODLAR) as (keyof HesapKodlari)[]) {
    if (k === "cariAltHesap") continue;
    const v = sp[`k_${k}`]?.trim();
    if (v && /^[\d.]{1,30}$/.test(v)) (kodlar[k] as string) = v;
  }
  kodlar.cariAltHesap = sp.alt !== "0";
  return { aralik: { bas, bit, sadeceYeni: sp.tumu !== "1" } as Aralik, kodlar };
}

export async function muhasebeKayitlari({ bas, bit, sadeceYeni }: Aralik) {
  const yeni = sadeceYeni ? { muhasebeyeAktarildi: null } : {};
  const [faturalar, hareketler] = await Promise.all([
    prisma.fatura.findMany({ where: { tarih: { gte: bas, lte: bit }, paraBirimi: "TRY", ...yeni }, include: { cari: { select: { kod: true, unvan: true } } } }),
    prisma.finansHareketi.findMany({
      where: { tarih: { gte: bas, lte: bit }, paraBirimi: "TRY", ...yeni },
      include: { cari: { select: { kod: true, unvan: true } }, bankaHesabi: true, kasa: true, hedefBankaHesabi: true, hedefKasa: true },
    }),
  ]);
  const hesap = (b: { ad: string; muhasebeKodu: string | null } | null, k: { ad: string; muhasebeKodu: string | null } | null) =>
    b ? { tur: "B" as const, ad: b.ad, muhasebeKodu: b.muhasebeKodu } : k ? { tur: "K" as const, ad: k.ad, muhasebeKodu: k.muhasebeKodu } : null;
  const kayitlar: (FaturaGirdi | HareketGirdi)[] = [
    ...faturalar.map((f): FaturaGirdi => ({ tur: "FATURA", id: f.id, yon: f.yon, faturaNo: f.faturaNo, tarih: f.tarih, cari: f.cari, tutar: f.tutar, kdvTutari: f.kdvTutari, tevkifatTutari: f.tevkifatTutari })),
    ...hareketler.map((h): HareketGirdi => ({
      tur: "HAREKET", id: h.id, tip: h.tip, tarih: h.tarih, tutar: h.tutar, cari: h.cari, belgeNo: h.belgeNo, aciklama: h.aciklama,
      hesap: hesap(h.bankaHesabi, h.kasa), hedef: hesap(h.hedefBankaHesabi, h.hedefKasa),
    })),
  ];
  return { kayitlar, faturaSayisi: faturalar.length, hareketSayisi: hareketler.length, faturaIdleri: faturalar.map((f) => f.id), hareketIdleri: hareketler.map((h) => h.id) };
}

export async function muhasebeFisi(aralik: Aralik, kodlar: HesapKodlari) {
  const k = await muhasebeKayitlari(aralik);
  return { ...k, satirlar: fisUret(k.kayitlar, kodlar) };
}
