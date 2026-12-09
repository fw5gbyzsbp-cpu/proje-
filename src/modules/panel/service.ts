import "server-only";
import { prisma } from "@/lib/prisma";
import type { OturumKullanicisi } from "@/modules/auth/oturum";
import { erisilebilirProjeIdleri, yetkiVar } from "@/modules/yetki/guard";
import { projeButceOzeti } from "@/modules/kesif/service";
import { nakitAkisi } from "@/modules/finans/service";
import { d, type Decimal } from "@/lib/para";

const GUN = 86_400_000;

export interface ProjePaneli {
  id: string; kod: string; ad: string;
  butce: Decimal; gercek: Decimal; sozlesme: Decimal; hakedis: Decimal; ilerleme: number | null;
  bugunKisi: number; dunRapor: "ONAYLANDI" | "TASLAK" | "YOK" | "PAZAR";
}

/** Yönetici (patron) paneli: aktif projelerin bütçe/maliyet/ilerleme özeti, saha durumu ve 30 günlük nakit beklentisi */
export async function yoneticiPaneli(u: OturumKullanicisi) {
  const idler = erisilebilirProjeIdleri(u);
  const projeler = await prisma.proje.findMany({ where: { deletedAt: null, durum: "DEVAM_EDIYOR", ...(idler === "TUMU" ? {} : { id: { in: idler } }) }, select: { id: true, kod: true, ad: true }, orderBy: { kod: "asc" } });
  const pid = projeler.map((p) => p.id);
  const t = new Date(); const bugun = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
  const dun = new Date(bugun.getTime() - GUN);
  const [butceler, sozlesmeler, hakedisler, puantaj, taseron, raporlar] = await Promise.all([
    Promise.all(pid.map((id) => projeButceOzeti(id))),
    prisma.sozlesme.findMany({ where: { projeId: { in: pid }, tip: "ISVEREN", durum: "ONAYLANDI", deletedAt: null }, select: { projeId: true, sozlesmeBedeli: true, zeyilnameler: { select: { bedelFarki: true } } } }),
    // İşveren hakedişlerinde son onaylı kümülatif iş tutarı = gerçekleşen iş
    prisma.hakedis.findMany({ where: { durum: { in: ["ONAYLANDI", "ODENDI"] }, sozlesme: { projeId: { in: pid }, tip: "ISVEREN" } }, select: { kumulatifIsTutari: true, donemBitis: true, sozlesme: { select: { projeId: true, id: true } } }, orderBy: { donemBitis: "desc" } }),
    prisma.puantaj.groupBy({ by: ["projeId"], where: { projeId: { in: pid }, tarih: bugun, deletedAt: null, durum: "CALISTI" }, _count: true }),
    prisma.taseronIscilikPuantaji.groupBy({ by: ["projeId"], where: { projeId: { in: pid }, tarih: bugun, deletedAt: null }, _sum: { kisiSayisi: true } }),
    prisma.gunlukRapor.findMany({ where: { projeId: { in: pid }, tarih: dun }, select: { projeId: true, durum: true } }),
  ]);
  const satirlar: ProjePaneli[] = projeler.map((p, i) => {
    const soz = sozlesmeler.filter((s) => s.projeId === p.id).reduce((t, s) => t.add(s.sozlesmeBedeli).add(s.zeyilnameler.reduce((z, x) => z.add(x.bedelFarki), d(0))), d(0));
    const sonlar = new Map<string, Decimal>();
    for (const h of hakedisler) if (h.sozlesme.projeId === p.id && !sonlar.has(h.sozlesme.id)) sonlar.set(h.sozlesme.id, d(h.kumulatifIsTutari));
    const hak = [...sonlar.values()].reduce((t, x) => t.add(x), d(0));
    const r = raporlar.find((x) => x.projeId === p.id);
    return {
      ...p, butce: butceler[i].butceToplam, gercek: butceler[i].gercekToplam, sozlesme: soz, hakedis: hak,
      ilerleme: soz.gt(0) ? Math.min(100, hak.div(soz).mul(100).toNumber()) : null,
      bugunKisi: (puantaj.find((x) => x.projeId === p.id)?._count ?? 0) + (taseron.find((x) => x.projeId === p.id)?._sum.kisiSayisi ?? 0),
      dunRapor: dun.getUTCDay() === 0 ? "PAZAR" : r ? (r.durum === "ONAYLANDI" ? "ONAYLANDI" : "TASLAK") : "YOK",
    };
  });
  let nakit = null;
  if (yetkiVar(u, "finans:goruntule")) {
    const n = await nakitAkisi(0, 1);
    const sinir = new Date(bugun.getTime() + 30 * GUN);
    const yakin = n.kalem.filter((k) => k.tarih <= sinir);
    const giris = yakin.filter((k) => k.yon === "giris").reduce((t, k) => t.add(k.tutar), d(0));
    const cikis = yakin.filter((k) => k.yon === "cikis").reduce((t, k) => t.add(k.tutar), d(0));
    nakit = { mevcut: n.mevcut, giris, cikis, sonra: n.mevcut.add(giris).sub(cikis), kalemler: yakin.slice(0, 8) };
  }
  return { satirlar, nakit, bugunKisi: satirlar.reduce((t, s) => t + s.bugunKisi, 0) };
}
