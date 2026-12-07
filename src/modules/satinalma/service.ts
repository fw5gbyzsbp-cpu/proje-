import "server-only";
import type { Prisma, TalepTipi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { d } from "@/lib/para";
import { bekleyenKimde } from "@/modules/onay/service";
import { satinalmaAsamalari } from "./hesap";

type Tx = Prisma.TransactionClient;

/** ST-2026-0001 / SP-2026-0001 — yıl içinde artan numara (yarışa karşı kilitli) */
export async function belgeNo(tx: Tx, onEk: "ST" | "SP") {
  const yil = new Date().getFullYear();
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${onEk === "ST" ? 7_340_101 : 7_340_102})`;
  const kalip = `${onEk}-${yil}-`;
  const son = onEk === "ST"
    ? await tx.satinAlmaTalebi.findFirst({ where: { no: { startsWith: kalip } }, orderBy: { no: "desc" }, select: { no: true } })
    : await tx.siparis.findFirst({ where: { no: { startsWith: kalip } }, orderBy: { no: "desc" }, select: { no: true } });
  const n = son ? Number(son.no.slice(kalip.length)) + 1 : 1;
  return `${kalip}${String(n).padStart(4, "0")}`;
}

export const TALEP_TIPI: Record<TalepTipi, string> = { MALZEME: "Malzeme", HIZMET: "Hizmet", ALT_YUKLENICI: "Alt yüklenici (taşeron) ihalesi" };
export const TALEP_BILESEN = { MALZEME: "MALZEME", HIZMET: "GENEL_GIDER", ALT_YUKLENICI: "TASERON" } as const;

/** Projenin şantiye deposu (yoksa oluşturur) */
export async function projeDeposu(tx: Tx, projeId: string) {
  const mevcut = await tx.depo.findFirst({ where: { projeId } });
  if (mevcut) return mevcut;
  const p = await tx.proje.findUniqueOrThrow({ where: { id: projeId } });
  return tx.depo.create({ data: { projeId, kod: `DEPO-${p.kod}`, ad: `${p.ad} şantiye deposu` } });
}

/** Liste ve detay için talep + aşamalar */
export async function talepleriGetir(where: Prisma.SatinAlmaTalebiWhereInput) {
  const talepler = await prisma.satinAlmaTalebi.findMany({
    where,
    include: {
      proje: { select: { id: true, ad: true, kod: true } },
      kalemler: { orderBy: { siraNo: "asc" } },
      teklifler: { select: { id: true } },
      siparisler: { include: { kalemler: { orderBy: { siraNo: "asc" } } }, orderBy: { createdAt: "desc" } },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  const ids = [...talepler.map((t) => t.id), ...talepler.flatMap((t) => t.siparisler.map((s) => s.id))];
  const onaylar = await prisma.onayTalebi.findMany({
    where: { belgeId: { in: ids }, durum: "ONAYDA" },
    include: { rota: { include: { adimlar: { include: { role: true, user: true } } } } },
  });
  const kimde = (belgeId: string) => {
    const o = onaylar.find((x) => x.belgeId === belgeId);
    if (!o) return null;
    return `${bekleyenKimde(o.rota.adimlar.find((a) => a.sira === o.mevcutSira))} onayında`;
  };
  return talepler.map((t) => {
    const s = t.siparisler.find((x) => x.durum !== "IPTAL") ?? t.siparisler[0] ?? null;
    const istenen = s ? s.kalemler.reduce((a, k) => a.add(k.miktar), d(0)) : d(0);
    const gelen = s ? s.kalemler.reduce((a, k) => a.add(k.teslimAlinan), d(0)) : d(0);
    const asamalar = satinalmaAsamalari({
      talepDurum: t.durum,
      onayBekleyen: kimde(t.id),
      teklifSayisi: t.teklifler.length,
      talepTarihi: t.talepTarihi.toLocaleDateString("tr-TR", { timeZone: "UTC" }),
      siparis: s ? { durum: s.durum, onayBekleyen: kimde(s.id), teslimYuzde: istenen.isZero() ? 0 : Math.round(gelen.div(istenen).mul(100).toNumber()) } : null,
    });
    return { ...t, siparis: s, asamalar };
  });
}
