import "server-only";
import { prisma } from "@/lib/prisma";
import { d } from "@/lib/para";
import { brutNet, netBrut, PARAM_2025, type BordroParam, type Dilim } from "./hesap";

export async function parametreOku(yil: number) {
  const p = (await prisma.bordroParametresi.findUnique({ where: { yil } })) ?? (await prisma.bordroParametresi.findFirst({ where: { yil: { lt: yil } }, orderBy: { yil: "desc" } }));
  if (!p) return { param: PARAM_2025, ucretlerNet: true, kaynakYil: null as number | null };
  const param: BordroParam = {
    asgariBrut: Number(p.asgariBrut), sgkTavanKatsayi: Number(p.sgkTavanKatsayi), sgkIsci: Number(p.sgkIsci), issizlikIsci: Number(p.issizlikIsci), sgkIsveren: Number(p.sgkIsveren),
    tesvikPuan: Number(p.tesvikPuan), issizlikIsveren: Number(p.issizlikIsveren), damga: Number(p.damga), dilimler: p.dilimler as Dilim[],
  };
  return { param, ucretlerNet: p.ucretlerNet, kaynakYil: p.yil };
}

const gunFarki = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;

/**
 * Ayın bordro satırlarını hesaplar (kaydetmez).
 * Kapsam: firmanın kendi personeli (taşeron işçileri hariç).
 *  - Günlük/saatlik ücretliler: o ayın puantaj tutarı (tüm projeler), gün = puantaj gün değeri
 *  - Aylık ücretliler: aylık ücret × çalışılan gün / 30 (işe giriş / çıkış günleri dikkate alınır)
 */
export async function bordroHesapla(yil: number, ay: number) {
  const { param, ucretlerNet } = await parametreOku(yil);
  const bas = new Date(Date.UTC(yil, ay - 1, 1)), bit = new Date(Date.UTC(yil, ay, 0));
  const [puantaj, aylikciler, oncekiler] = await Promise.all([
    prisma.puantaj.groupBy({
      by: ["personelId", "projeId"], where: { tarih: { gte: bas, lte: bit }, deletedAt: null, personel: { taseronCariId: null, deletedAt: null } },
      _sum: { tutar: true, gunDegeri: true, fazlaMesaiSaat: true },
    }),
    prisma.personel.findMany({
      where: { deletedAt: null, taseronCariId: null, ucretTipi: "AYLIK", aylikUcret: { gt: 0 }, OR: [{ iseGiris: null }, { iseGiris: { lte: bit } }], AND: [{ OR: [{ istenCikis: null }, { istenCikis: { gte: bas } }] }] },
    }),
    prisma.bordroSatiri.groupBy({ by: ["personelId"], where: { bordro: { yil, ay: { lt: ay } } }, _sum: { gvMatrahi: true } }),
  ]);
  const onceki = new Map(oncekiler.map((o) => [o.personelId, d(o._sum.gvMatrahi ?? 0)]));
  type Kaynak = { personelId: string; gun: number; mesai: number; tutar: ReturnType<typeof d>; projeler: { projeId: string; gun: number; tutar: string }[] };
  const kaynak = new Map<string, Kaynak>();
  const aylikIdler = new Set(aylikciler.map((p) => p.id));
  for (const p of puantaj) {
    if (aylikIdler.has(p.personelId)) continue;
    const k = kaynak.get(p.personelId) ?? { personelId: p.personelId, gun: 0, mesai: 0, tutar: d(0), projeler: [] };
    const t = d(p._sum.tutar ?? 0), g = Number(p._sum.gunDegeri ?? 0);
    k.gun += g; k.mesai += Number(p._sum.fazlaMesaiSaat ?? 0); k.tutar = k.tutar.add(t);
    k.projeler.push({ projeId: p.projeId, gun: g, tutar: t.toFixed(2) });
    kaynak.set(p.personelId, k);
  }
  for (const p of aylikciler) {
    const ilk = p.iseGiris && p.iseGiris > bas ? p.iseGiris : bas, son = p.istenCikis && p.istenCikis < bit ? p.istenCikis : bit;
    const tamAy = ilk.getTime() === bas.getTime() && son.getTime() === bit.getTime();
    const gun = tamAy ? 30 : Math.min(30, Math.max(0, gunFarki(ilk, son)));
    if (!gun) continue;
    kaynak.set(p.id, { personelId: p.id, gun, mesai: 0, tutar: d(p.aylikUcret!).mul(gun).div(30), projeler: [] });
  }
  const satirlar = [...kaynak.values()].filter((k) => k.tutar.gt(0)).map((k) => {
    const gunOrani = Math.min(1, k.gun / 30);
    const r = ucretlerNet ? netBrut(k.tutar, onceki.get(k.personelId) ?? 0, ay, param, gunOrani) : brutNet(k.tutar, onceki.get(k.personelId) ?? 0, ay, param, gunOrani);
    return { personelId: k.personelId, gun: k.gun, fazlaMesaiSaat: k.mesai, kaynakTutar: k.tutar.toFixed(2), projeler: k.projeler, ...r };
  });
  return { satirlar, ucretlerNet, param };
}
