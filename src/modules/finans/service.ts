import "server-only";
import type { CekSenetDurumu, FinansHareketTipi, Prisma, TeminatDurumu, TeminatTuru } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { d, type Decimal } from "@/lib/para";

export const HAREKET_TIPI: Record<FinansHareketTipi, { ad: string; yon: 1 | -1 | 0 }> = {
  TAHSILAT: { ad: "Tahsilat", yon: 1 }, ODEME: { ad: "Ödeme", yon: -1 }, VIRMAN: { ad: "Virman", yon: 0 },
  MASRAF: { ad: "Masraf / komisyon", yon: -1 }, GELIR: { ad: "Faiz / diğer gelir", yon: 1 },
};
export const CEK_DURUM: Record<CekSenetDurumu, { ad: string; renk: "gri" | "sari" | "yesil" | "mavi" | "kirmizi" }> = {
  PORTFOYDE: { ad: "Portföyde", renk: "mavi" }, TAHSILE_VERILDI: { ad: "Tahsilde", renk: "sari" }, TAHSIL_EDILDI: { ad: "Tahsil edildi", renk: "yesil" },
  CIROLANDI: { ad: "Ciro edildi", renk: "gri" }, ODENDI: { ad: "Ödendi", renk: "yesil" }, KARSILIKSIZ: { ad: "Karşılıksız", renk: "kirmizi" }, IPTAL: { ad: "İptal", renk: "gri" },
};
export const TEMINAT_TURU: Record<TeminatTuru, string> = { GECICI: "Geçici", KESIN: "Kesin", AVANS: "Avans", EK_KESIN: "Ek kesin", DIGER: "Diğer" };
export const TEMINAT_DURUM: Record<TeminatDurumu, { ad: string; renk: "gri" | "sari" | "yesil" | "mavi" | "kirmizi" }> = {
  AKTIF: { ad: "Aktif", renk: "mavi" }, IADE_EDILDI: { ad: "İade edildi", renk: "yesil" }, NAKDE_CEVRILDI: { ad: "Nakde çevrildi", renk: "kirmizi" }, IPTAL: { ad: "İptal", renk: "gri" },
};

/** Banka ve kasa bakiyeleri (açılış + giren − çıkan; virman çıkış hesabından düşer, hedefe girer) */
export async function hesapBakiyeleri() {
  const [bankalar, kasalar, hareket] = await Promise.all([
    prisma.bankaHesabi.findMany({ orderBy: [{ aktif: "desc" }, { ad: "asc" }] }),
    prisma.kasa.findMany({ orderBy: [{ aktif: "desc" }, { ad: "asc" }], include: { proje: { select: { ad: true } } } }),
    prisma.finansHareketi.groupBy({ by: ["tip", "bankaHesabiId", "kasaId", "hedefBankaHesabiId", "hedefKasaId"], _sum: { tutar: true } }),
  ]);
  const banka = new Map<string, Decimal>(), kasa = new Map<string, Decimal>();
  const ekle = (m: Map<string, Decimal>, id: string | null, t: Decimal) => { if (id) m.set(id, (m.get(id) ?? d(0)).add(t)); };
  for (const h of hareket) {
    const t = d(h._sum.tutar ?? 0);
    const yon = HAREKET_TIPI[h.tip].yon;
    const kaynak = h.tip === "VIRMAN" ? t.neg() : t.mul(yon);
    ekle(banka, h.bankaHesabiId, kaynak); ekle(kasa, h.kasaId, kaynak);
    if (h.tip === "VIRMAN") { ekle(banka, h.hedefBankaHesabiId, t); ekle(kasa, h.hedefKasaId, t); }
  }
  return {
    bankalar: bankalar.map((b) => ({ ...b, bakiye: d(b.acilisBakiyesi).add(banka.get(b.id) ?? 0) })),
    kasalar: kasalar.map((k) => ({ ...k, bakiye: d(k.acilisBakiyesi).add(kasa.get(k.id) ?? 0) })),
  };
}

export type EkstreSatiri = { tarih: Date; tur: string; aciklama: string; borc: Decimal; alacak: Decimal; bag?: string };

/**
 * Cari ekstresi. Bakiye (+) = cari bize borçlu (alacağımız), (−) = biz cariye borçluyuz.
 *   Satış faturası, işveren hakedişi (faturasız), verdiğimiz ödeme, verdiğimiz çek → BORÇ (cari borçlanır)
 *   Alış faturası, taşeron hakedişi (faturasız), aldığımız tahsilat, aldığımız çek → ALACAK
 */
export async function cariEkstre(cariId: string, opt: { projeId?: string } = {}) {
  const pw = opt.projeId ? { projeId: opt.projeId } : {};
  const [faturalar, hakedisler, hareketler, cekler] = await Promise.all([
    prisma.fatura.findMany({ where: { cariId, ...pw } }),
    prisma.hakedis.findMany({ where: { durum: { in: ["ONAYLANDI", "ODENDI"] }, sozlesme: { cariId, deletedAt: null, ...pw } }, include: { sozlesme: { select: { no: true, tip: true, id: true } } } }),
    prisma.finansHareketi.findMany({ where: { cariId, tip: { in: ["ODEME", "TAHSILAT"] }, ...pw }, include: { bankaHesabi: { select: { ad: true } }, kasa: { select: { ad: true } } } }),
    prisma.cekSenet.findMany({ where: { OR: [{ cariId }, { ciroCariId: cariId }], durum: { not: "IPTAL" }, ...pw } }),
  ]);
  const faturaliHakedis = new Set(faturalar.map((f) => f.hakedisId).filter(Boolean));
  const s: EkstreSatiri[] = [];
  for (const f of faturalar) {
    const satis = f.yon === "SATIS";
    const net = d(f.toplamTutar).sub(f.tevkifatTutari);
    s.push({ tarih: f.tarih, tur: satis ? "Satış faturası" : "Alış faturası", aciklama: f.faturaNo, borc: satis ? net : d(0), alacak: satis ? d(0) : net, bag: `/finans/faturalar?ac=${f.id}` });
  }
  for (const h of hakedisler) {
    if (faturaliHakedis.has(h.id)) continue;
    const gelir = h.sozlesme.tip === "ISVEREN";
    s.push({ tarih: h.donemBitis, tur: "Hakediş", aciklama: `${h.sozlesme.no} · ${h.no}. hakediş (net)`, borc: gelir ? d(h.odenecekNetTutar) : d(0), alacak: gelir ? d(0) : d(h.odenecekNetTutar), bag: `/sozlesmeler/${h.sozlesme.id}/hakedis/${h.id}` });
  }
  for (const h of hareketler) {
    const tah = h.tip === "TAHSILAT";
    s.push({ tarih: h.tarih, tur: tah ? "Tahsilat" : "Ödeme", aciklama: [h.bankaHesabi?.ad ?? h.kasa?.ad, h.belgeNo, h.aciklama].filter(Boolean).join(" · "), borc: tah ? d(0) : d(h.tutar), alacak: tah ? d(h.tutar) : d(0) });
  }
  for (const c of cekler) {
    const tur = c.tur === "CEK" ? "Çek" : "Senet";
    if (c.cariId === cariId) {
      const alinan = c.yon === "GELIR";
      if (alinan && c.durum === "KARSILIKSIZ") continue;
      s.push({ tarih: c.duzenleme, tur: alinan ? `Alınan ${tur.toLowerCase()}` : `Verilen ${tur.toLowerCase()}`, aciklama: `${c.no} · vade ${c.vade.toLocaleDateString("tr-TR", { timeZone: "UTC" })}`, borc: alinan ? d(0) : d(c.tutar), alacak: alinan ? d(c.tutar) : d(0) });
    }
    if (c.ciroCariId === cariId && c.durum === "CIROLANDI") {
      s.push({ tarih: c.updatedAt, tur: `Ciro edilen ${tur.toLowerCase()}`, aciklama: c.no, borc: d(c.tutar), alacak: d(0) });
    }
  }
  s.sort((a, b) => a.tarih.getTime() - b.tarih.getTime());
  let bakiye = d(0);
  const satirlar = s.map((x) => { bakiye = bakiye.add(x.borc).sub(x.alacak); return { ...x, bakiye }; });
  return { satirlar, bakiye, borc: s.reduce((t, x) => t.add(x.borc), d(0)), alacak: s.reduce((t, x) => t.add(x.alacak), d(0)) };
}

/** Tüm carilerin bakiyesi (özet ekran için; ekstre ile aynı kurallar) */
export async function cariBakiyeleri() {
  const cariler = await prisma.cari.findMany({ where: { deletedAt: null }, select: { id: true, unvan: true, tipler: true } });
  const sonuc = await Promise.all(cariler.map(async (c) => ({ ...c, ...(await cariEkstre(c.id)) })));
  return sonuc.filter((c) => c.satirlar.length > 0).map(({ satirlar, ...c }) => ({ ...c, hareket: satirlar.length }));
}

/** Fatura başına ödenen/tahsil edilen ve kalan */
export async function faturaOdemeleri(ids: string[]) {
  const g = ids.length ? await prisma.finansHareketi.groupBy({ by: ["faturaId"], where: { faturaId: { in: ids } }, _sum: { tutar: true } }) : [];
  return new Map(g.map((x) => [x.faturaId!, d(x._sum.tutar ?? 0)]));
}

const ayBasi = (t: Date) => new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1));
const ayAnahtar = (t: Date) => t.toISOString().slice(0, 7);

/**
 * Nakit akışı: geçmiş aylar gerçekleşen (banka/kasa hareketleri), gelecek aylar beklenen
 * (çek/senet vadeleri, açık fatura vadeleri, onaylı ödenmemiş hakedişler).
 */
export async function nakitAkisi(ayGeri = 3, ayIleri = 9) {
  const bugun = new Date();
  const bas = ayBasi(new Date(Date.UTC(bugun.getUTCFullYear(), bugun.getUTCMonth() - ayGeri, 1)));
  const bit = new Date(Date.UTC(bugun.getUTCFullYear(), bugun.getUTCMonth() + ayIleri + 1, 1));
  const aylar: string[] = [];
  for (let t = new Date(bas); t < bit; t = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 1))) aylar.push(ayAnahtar(t));
  const satir = () => new Map(aylar.map((a) => [a, d(0)]));
  const gercek = { giris: satir(), cikis: satir() };
  const beklenen = { giris: satir(), cikis: satir() };
  const kalem: { ay: string; yon: "giris" | "cikis"; tur: string; aciklama: string; tutar: Decimal; tarih: Date }[] = [];
  const bugunAy = ayAnahtar(bugun);
  const ekleB = (tarih: Date, yon: "giris" | "cikis", tur: string, aciklama: string, tutar: Decimal) => {
    const a = tarih < ayBasi(bugun) ? bugunAy : ayAnahtar(tarih); // vadesi geçmiş → bu ay
    if (!beklenen[yon].has(a) || tutar.lte(0)) return;
    beklenen[yon].set(a, beklenen[yon].get(a)!.add(tutar));
    kalem.push({ ay: a, yon, tur, aciklama, tutar, tarih });
  };

  const [hareketler, cekler, faturalar, hakedisler] = await Promise.all([
    prisma.finansHareketi.findMany({ where: { tarih: { gte: bas, lt: bit }, tip: { not: "VIRMAN" } }, select: { tip: true, tarih: true, tutar: true } }),
    prisma.cekSenet.findMany({ where: { durum: { in: ["PORTFOYDE", "TAHSILE_VERILDI"] } }, include: { cari: { select: { unvan: true } } } }),
    prisma.fatura.findMany({ include: { cari: { select: { unvan: true } } } }),
    prisma.hakedis.findMany({ where: { durum: "ONAYLANDI" }, include: { sozlesme: { include: { cari: { select: { unvan: true } } } } } }),
  ]);
  for (const h of hareketler) {
    const a = ayAnahtar(h.tarih);
    const yon = HAREKET_TIPI[h.tip].yon > 0 ? "giris" : "cikis";
    gercek[yon].set(a, (gercek[yon].get(a) ?? d(0)).add(h.tutar));
  }
  // Verilen çekler GIDER yönlü ve "PORTFOYDE" iken henüz ödenmemiştir
  for (const c of cekler) ekleB(c.vade, c.yon === "GELIR" ? "giris" : "cikis", c.tur === "CEK" ? "Çek" : "Senet", `${c.cari.unvan} · ${c.no}`, d(c.tutar));
  const odenen = await faturaOdemeleri(faturalar.map((f) => f.id));
  const faturaliHakedis = new Set(faturalar.map((f) => f.hakedisId).filter(Boolean));
  for (const f of faturalar) {
    const kalan = d(f.toplamTutar).sub(f.tevkifatTutari).sub(odenen.get(f.id) ?? 0);
    ekleB(f.vadeTarihi ?? f.tarih, f.yon === "SATIS" ? "giris" : "cikis", f.yon === "SATIS" ? "Satış faturası" : "Alış faturası", `${f.cari.unvan} · ${f.faturaNo}`, kalan);
  }
  for (const h of hakedisler) {
    if (faturaliHakedis.has(h.id)) continue;
    const vade = new Date(h.donemBitis.getTime() + 30 * 86_400_000);
    ekleB(vade, h.sozlesme.tip === "ISVEREN" ? "giris" : "cikis", "Hakediş", `${h.sozlesme.cari.unvan} · ${h.sozlesme.no}/${h.no}`, d(h.odenecekNetTutar));
  }
  const { bankalar, kasalar } = await hesapBakiyeleri();
  const mevcut = [...bankalar, ...kasalar].filter((x) => x.paraBirimi === "TRY").reduce((t, x) => t.add(x.bakiye), d(0));
  return { aylar, bugunAy, gercek, beklenen, kalem: kalem.sort((a, b) => a.tarih.getTime() - b.tarih.getTime()), mevcut };
}

/** Proje bazında gelir-gider (gerçekleşen tahsilat/ödeme + onaylı hakediş ve faturalar) */
export async function projeGelirGider() {
  const [h, projeler] = await Promise.all([
    prisma.finansHareketi.groupBy({ by: ["projeId", "tip"], where: { projeId: { not: null }, tip: { not: "VIRMAN" } }, _sum: { tutar: true } }),
    prisma.proje.findMany({ where: { deletedAt: null }, select: { id: true, ad: true, kod: true } }),
  ]);
  return projeler.map((p) => {
    const g = h.filter((x) => x.projeId === p.id);
    const giris = g.filter((x) => HAREKET_TIPI[x.tip].yon > 0).reduce((t, x) => t.add(x._sum.tutar ?? 0), d(0));
    const cikis = g.filter((x) => HAREKET_TIPI[x.tip].yon < 0).reduce((t, x) => t.add(x._sum.tutar ?? 0), d(0));
    return { ...p, giris, cikis, net: giris.sub(cikis) };
  }).filter((p) => !p.giris.isZero() || !p.cikis.isZero());
}

export type Tx = Prisma.TransactionClient;
