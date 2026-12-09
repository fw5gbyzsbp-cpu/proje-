import "server-only";
import { prisma } from "@/lib/prisma";
import { tarihDate } from "@/lib/sema";

export interface GunlukOzet {
  personel: { meslek: string; kadrolu: number; taseron: number }[];
  kadroluToplam: number; taseronPersonelToplam: number;
  taseronEkip: { taseron: string; meslek: string | null; kisi: number; mahal: string | null }[];
  taseronEkipToplam: number;
  izinliRaporlu: number;
  ekipman: { ad: string; calisma: number; bekleme: number; ariza: number; sefer: number | null }[];
  beton: { sinif: string; m3: number; mahal: string; tedarikci: string | null; irsaliye: string }[];
  betonToplam: number;
  demir: { irsaliye: string; tedarikci: string | null; kg: number; caplar: string }[];
  demirToplamKg: number;
  duvar: { malzeme: string; adet: number; irsaliye: string | null }[];
  imalat: { tanim: string; mahal: string | null; miktar: number; birim: string; taseron: string | null }[];
  teslimat: { irsaliye: string; tedarikci: string; kalemler: string }[];
}

const n = (x: unknown) => Number(x ?? 0);

/** Bir projenin bir günde sahaya girilen tüm verisinin özeti (günlük faaliyet raporu için) */
export async function gunlukOzet(projeId: string, tarihStr: string): Promise<GunlukOzet> {
  const tarih = tarihDate(tarihStr);
  const w = { projeId, tarih, deletedAt: null };
  const [puantaj, taseronP, ekipman, beton, demir, duvar, imalat, irsaliye] = await Promise.all([
    prisma.puantaj.findMany({ where: w, include: { personel: { select: { taseronCariId: true, meslek: { select: { ad: true } } } } } }),
    prisma.taseronIscilikPuantaji.findMany({ where: w, include: { taseron: { select: { unvan: true } }, meslek: { select: { ad: true } } } }),
    prisma.ekipmanPuantaji.findMany({ where: w, include: { ekipman: { select: { ad: true } } } }),
    prisma.betonGirisi.findMany({ where: w, include: { tedarikci: { select: { unvan: true } } }, orderBy: { saat: "asc" } }),
    prisma.demirGirisi.findMany({ where: w, include: { tedarikci: { select: { unvan: true } }, kalemler: true } }),
    prisma.duvarMalzemeGirisi.findMany({ where: w, include: { malzeme: { select: { ad: true } } } }),
    prisma.imalatKaydi.findMany({ where: w, include: { taseron: { select: { unvan: true } } } }),
    prisma.irsaliye.findMany({ where: { tarih, depo: { projeId } }, include: { tedarikci: { select: { unvan: true } }, kalemler: { include: { malzeme: { select: { ad: true } } } } } }),
  ]);
  const calisan = puantaj.filter((p) => p.durum === "CALISTI" && n(p.gunDegeri) > 0);
  const meslekler = new Map<string, { kadrolu: number; taseron: number }>();
  for (const p of calisan) {
    const m = meslekler.get(p.personel.meslek.ad) ?? { kadrolu: 0, taseron: 0 };
    if (p.personel.taseronCariId) m.taseron++; else m.kadrolu++;
    meslekler.set(p.personel.meslek.ad, m);
  }
  const personel = [...meslekler.entries()].map(([meslek, v]) => ({ meslek, ...v })).sort((a, b) => b.kadrolu + b.taseron - a.kadrolu - a.taseron);
  const taseronEkip = taseronP.map((t) => ({ taseron: t.taseron.unvan, meslek: t.meslek?.ad ?? null, kisi: t.kisiSayisi, mahal: t.mahal }));
  const betonL = beton.map((b) => ({ sinif: b.betonSinifi, m3: n(b.miktarM3), mahal: b.dokumMahalli, tedarikci: b.tedarikci?.unvan ?? null, irsaliye: b.irsaliyeNo }));
  const demirL = demir.map((d) => ({ irsaliye: d.irsaliyeNo, tedarikci: d.tedarikci?.unvan ?? null, kg: n(d.toplamKg), caplar: [...new Set(d.kalemler.map((k) => k.cap))].sort((a, b) => a - b).map((c) => `Ø${c}`).join(" ") }));
  return {
    personel,
    kadroluToplam: personel.reduce((t, x) => t + x.kadrolu, 0),
    taseronPersonelToplam: personel.reduce((t, x) => t + x.taseron, 0),
    taseronEkip, taseronEkipToplam: taseronEkip.reduce((t, x) => t + x.kisi, 0),
    izinliRaporlu: puantaj.length - calisan.length,
    ekipman: ekipman.map((e) => ({ ad: e.ekipman.ad, calisma: n(e.calismaSaati), bekleme: n(e.beklemeSaati), ariza: n(e.arizaSaati), sefer: e.seferSayisi === null ? null : n(e.seferSayisi) })),
    beton: betonL, betonToplam: betonL.reduce((t, x) => t + x.m3, 0),
    demir: demirL, demirToplamKg: demirL.reduce((t, x) => t + x.kg, 0),
    duvar: duvar.map((d) => ({ malzeme: d.malzeme.ad, adet: n(d.adet), irsaliye: d.irsaliyeNo })),
    imalat: imalat.map((i) => ({ tanim: i.tanim, mahal: i.mahal, miktar: n(i.miktar), birim: i.birim, taseron: i.taseron?.unvan ?? null })),
    teslimat: irsaliye.map((i) => ({ irsaliye: i.irsaliyeNo, tedarikci: i.tedarikci.unvan, kalemler: i.kalemler.map((k) => `${k.malzeme?.ad ?? k.tanim ?? "Kalem"} ${n(k.miktar).toLocaleString("tr-TR")} ${k.birim ?? ""}`.trim()).join(", ") })),
  };
}

export const toplamKisi = (o: GunlukOzet) => o.kadroluToplam + o.taseronPersonelToplam + o.taseronEkipToplam;

/** Rapor kaydı + özet (onaylıysa dondurulmuş özet) */
export async function gunlukRapor(projeId: string, tarihStr: string) {
  const rapor = await prisma.gunlukRapor.findUnique({ where: { projeId_tarih: { projeId, tarih: tarihDate(tarihStr) } }, include: { hazirlayan: { select: { adSoyad: true } } } });
  const ozet = rapor?.durum === "ONAYLANDI" && rapor.ozetAnlikGoruntu ? (rapor.ozetAnlikGoruntu as unknown as GunlukOzet) : await gunlukOzet(projeId, tarihStr);
  return { rapor, ozet };
}
