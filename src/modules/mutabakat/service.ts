import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { d } from "@/lib/para";
import { metrajToplamlari } from "@/modules/sozlesme/service";
import { mutabakatSatiri, teorikTuketim } from "./hesap";

type Tx = Prisma.TransactionClient | typeof prisma;

/**
 * Sözleşme başından `bitis` tarihine kadar kümülatif malzeme mutabakatı.
 * Verilen: taşerona yapılan stok çıkışları (proje depoları), iade: taşerondan geri gelen girişler.
 * `haricId`: yeniden hesaplanan mutabakatın kendisi (önceki kesintilere sayılmaz).
 */
export async function mutabakatHesapla(tx: Tx, sozlesmeId: string, bitis: Date, haricId?: string) {
  const s = await tx.sozlesme.findUniqueOrThrow({ where: { id: sozlesmeId }, select: { id: true, projeId: true, cariId: true } });
  const [hareketler, normlar, metraj, onceki] = await Promise.all([
    tx.stokHareketi.findMany({
      where: { taseronCariId: s.cariId, depo: { projeId: s.projeId }, tarih: { lte: bitis }, tip: { in: ["CIKIS", "GIRIS"] } },
      select: { malzemeId: true, tip: true, miktar: true, birimMaliyet: true },
    }),
    tx.malzemeSarfiyatNormu.findMany({ where: { sozlesmeKalemi: { sozlesmeId: s.id } } }),
    metrajToplamlari(tx, s.id, bitis),
    tx.malzemeMutabakatKalemi.groupBy({
      by: ["malzemeId"],
      where: { mutabakat: { sozlesmeId: s.id, durum: "ONAYLANDI", ...(haricId ? { id: { not: haricId } } : {}) } },
      _sum: { kesintiTutari: true },
    }),
  ]);

  const teorik = teorikTuketim(normlar.map((n) => ({ malzemeId: n.malzemeId, metraj: metraj.get(n.sozlesmeKalemiId) ?? 0, birimBasinaMiktar: n.birimBasinaMiktar, fireOrani: n.fireOrani })));
  const malzemeIdleri = [...new Set([...hareketler.map((h) => h.malzemeId), ...teorik.keys()])];

  // Birim fiyat: taşerona çıkışların ağırlıklı ortalama maliyeti; yoksa malzemenin son bilinen giriş maliyeti
  const yedekFiyat = new Map<string, ReturnType<typeof d>>();
  const fiyatsiz = malzemeIdleri.filter((id) => !hareketler.some((h) => h.malzemeId === id && h.tip === "CIKIS" && h.birimMaliyet));
  if (fiyatsiz.length) {
    const son = await tx.stokHareketi.findMany({
      where: { malzemeId: { in: fiyatsiz }, tip: { in: ["GIRIS", "TRANSFER_GIRIS"] }, birimMaliyet: { not: null } },
      orderBy: { tarih: "desc" }, distinct: ["malzemeId"], select: { malzemeId: true, birimMaliyet: true },
    });
    for (const x of son) yedekFiyat.set(x.malzemeId, d(x.birimMaliyet!));
  }

  return malzemeIdleri.map((malzemeId) => {
    const hs = hareketler.filter((h) => h.malzemeId === malzemeId);
    const cikis = hs.filter((h) => h.tip === "CIKIS");
    const verilen = cikis.reduce((t, h) => t.add(h.miktar), d(0));
    const iade = hs.filter((h) => h.tip === "GIRIS").reduce((t, h) => t.add(h.miktar), d(0));
    const fiyatli = cikis.filter((h) => h.birimMaliyet);
    const fMiktar = fiyatli.reduce((t, h) => t.add(h.miktar), d(0));
    const birimFiyat = fMiktar.gt(0)
      ? fiyatli.reduce((t, h) => t.add(d(h.miktar).mul(h.birimMaliyet!)), d(0)).div(fMiktar).toDecimalPlaces(2)
      : yedekFiyat.get(malzemeId)?.toDecimalPlaces(2) ?? d(0);
    const t = teorik.get(malzemeId) ?? { teorik: d(0), fire: d(0) };
    const oncekiKesinti = d(onceki.find((o) => o.malzemeId === malzemeId)?._sum.kesintiTutari ?? 0);
    const r = mutabakatSatiri({ verilen, iade, teorik: t.teorik, izinliFire: t.fire, birimFiyat, oncekiKesinti });
    return {
      malzemeId, verilen, iade, teorikTuketim: t.teorik.toDecimalPlaces(3), izinliFire: t.fire.toDecimalPlaces(3),
      fazlaKullanim: r.fazlaKullanim, birimFiyat, kesintiTutari: r.kesintiTutari, kumulatifKesinti: r.kumulatifKesinti,
      normVar: teorik.has(malzemeId),
    };
  });
}

/** TASLAK mutabakatın satırlarını yeniden yazar */
export async function mutabakatYaz(tx: Prisma.TransactionClient, mutabakatId: string) {
  const m = await tx.malzemeMutabakati.findUniqueOrThrow({ where: { id: mutabakatId } });
  const satirlar = await mutabakatHesapla(tx, m.sozlesmeId, m.donemBit, m.id);
  await tx.malzemeMutabakatKalemi.deleteMany({ where: { mutabakatId } });
  if (satirlar.length) {
    await tx.malzemeMutabakatKalemi.createMany({
      data: satirlar.map((x) => ({
        mutabakatId, malzemeId: x.malzemeId, verilen: x.verilen, iade: x.iade, teorikTuketim: x.teorikTuketim, izinliFire: x.izinliFire,
        fazlaKullanim: x.fazlaKullanim, birimFiyat: x.birimFiyat, kesintiTutari: x.kesintiTutari,
      })),
    });
  }
  return satirlar;
}

/** Projede beton ve demir: keşif ↔ gelen ↔ imalat karşılaştırması */
export async function betonDemirKarsilastirma(projeId: string) {
  const revizyonlar = await prisma.kesifRevizyonu.findMany({ where: { gecerliButce: true, kesif: { projeId } }, select: { id: true } });
  const revIdleri = revizyonlar.map((r) => r.id);
  const [betonlar, kesifKalemleri, demirler] = await Promise.all([
    prisma.betonGirisi.findMany({ where: { projeId, deletedAt: null }, select: { kesifKalemiId: true, miktarM3: true, betonSinifi: true, toplamTutar: true } }),
    prisma.kesifKalemi.findMany({ where: { revizyonId: { in: revIdleri }, grup: false }, select: { id: true, pozNo: true, tanim: true, birim: true, miktar: true, oncekiKalemId: true } }),
    prisma.demirGirisKalemi.findMany({ where: { demirGirisi: { projeId, deletedAt: null } }, select: { cap: true, miktarKg: true } }),
  ]);

  // Beton: m³ keşif kalemleri + bağlı beton girişleri
  const betonKalemIdleri = new Set(betonlar.map((b) => b.kesifKalemiId).filter((x): x is string => !!x));
  const betonKalemleri = kesifKalemleri.filter((k) => k.birim === "M3" && (betonKalemIdleri.has(k.id) || /beton/i.test(k.tanim)));
  const imalat = await prisma.imalatKaydi.groupBy({
    by: ["kesifKalemiId"], where: { projeId, deletedAt: null, kesifKalemiId: { in: kesifKalemleri.map((k) => k.id) } }, _sum: { miktar: true },
  });
  const imalatMiktari = (id: string) => d(imalat.find((x) => x.kesifKalemiId === id)?._sum.miktar ?? 0);

  const beton = betonKalemleri.map((k) => {
    const gelen = betonlar.filter((b) => b.kesifKalemiId === k.id).reduce((t, b) => t.add(b.miktarM3), d(0));
    return { id: k.id, pozNo: k.pozNo, tanim: k.tanim, kesif: d(k.miktar), gelen, imalat: imalatMiktari(k.id) };
  });
  const bagsizBeton = betonlar.filter((b) => !b.kesifKalemiId || !betonKalemleri.some((k) => k.id === b.kesifKalemiId)).reduce((t, b) => t.add(b.miktarM3), d(0));
  const betonToplamGelen = betonlar.reduce((t, b) => t.add(b.miktarM3), d(0));

  // Demir: TON/KG birimli donatı kalemleri (kg'a çevrilir)
  const demirKalemleri = kesifKalemleri.filter((k) => (k.birim === "TON" || k.birim === "KG") && /demir|donat|çeli|celi|nerv[üu]rl/i.test(k.tanim));
  const kg = (k: { birim: string; miktar: Prisma.Decimal | ReturnType<typeof d> }, x: Prisma.Decimal | ReturnType<typeof d>) => (k.birim === "TON" ? d(x).mul(1000) : d(x));
  const demirKesifKg = demirKalemleri.reduce((t, k) => t.add(kg(k, k.miktar)), d(0));
  const demirImalatKg = demirKalemleri.reduce((t, k) => t.add(kg(k, imalatMiktari(k.id))), d(0));
  const capBazinda = new Map<number, ReturnType<typeof d>>();
  for (const x of demirler) capBazinda.set(x.cap, (capBazinda.get(x.cap) ?? d(0)).add(x.miktarKg));
  const demirGelenKg = [...capBazinda.values()].reduce((t, x) => t.add(x), d(0));

  return {
    beton, bagsizBeton, betonToplamGelen,
    demir: {
      kalemler: demirKalemleri.map((k) => ({ id: k.id, pozNo: k.pozNo, tanim: k.tanim, kesifKg: kg(k, k.miktar), imalatKg: kg(k, imalatMiktari(k.id)) })),
      kesifKg: demirKesifKg, gelenKg: demirGelenKg, imalatKg: demirImalatKg,
      caplar: [...capBazinda.entries()].sort((a, b) => a[0] - b[0]).map(([cap, miktar]) => ({ cap, miktar })),
    },
  };
}
