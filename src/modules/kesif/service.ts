import "server-only";
import type { MaliyetAsamasi, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { d } from "@/lib/para";
import { dolayliToplam } from "@/modules/dolayli/hesap";
import { agacKur, bilesenTopla, toplamBilesen, type Bilesenler } from "./hesap";

/** Revizyonu tüm kalemleriyle (ağaç korunarak) yeni revizyon numarasına kopyalar */
export async function revizyonKopyala(
  tx: Prisma.TransactionClient,
  kaynakRevizyonId: string,
  opt: { aciklama?: string | null; asama?: MaliyetAsamasi } = {},
) {
  const kaynak = await tx.kesifRevizyonu.findUniqueOrThrow({ where: { id: kaynakRevizyonId } });
  const son = await tx.kesifRevizyonu.aggregate({ where: { kesifId: kaynak.kesifId }, _max: { revizyonNo: true } });
  const rev = await tx.kesifRevizyonu.create({
    data: { kesifId: kaynak.kesifId, revizyonNo: (son._max.revizyonNo ?? 0) + 1, aciklama: opt.aciklama ?? null, asama: opt.asama ?? kaynak.asama },
  });
  const kalemler = await tx.kesifKalemi.findMany({ where: { revizyonId: kaynak.id } });
  const idMap = new Map(kalemler.map((k) => [k.id, crypto.randomUUID()]));
  if (kalemler.length)
    await tx.kesifKalemi.createMany({
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      data: kalemler.map(({ id, revizyonId: _r, ...k }) => ({
        ...k,
        id: idMap.get(id)!,
        revizyonId: rev.id,
        parentId: k.parentId ? idMap.get(k.parentId) ?? null : null,
        oncekiKalemId: id,
      })),
    });
  return rev;
}

export async function revizyonAgaci(revizyonId: string) {
  const kalemler = await prisma.kesifKalemi.findMany({ where: { revizyonId }, orderBy: { siraNo: "asc" } });
  return agacKur(kalemler);
}

/**
 * Proje bütçesi = her keşfin "geçerli bütçe" revizyonu toplamı.
 * Gerçekleşen = MaliyetHareketi (Faz 2'de saha kayıtlarıyla dolar).
 */
export async function projeButceOzeti(projeId: string) {
  const revizyonlar = await prisma.kesifRevizyonu.findMany({
    where: { gecerliButce: true, kesif: { projeId } },
    include: { kesif: true, kalemler: true },
  });
  let butce: Bilesenler = { malzeme: d(0), iscilik: d(0), taseron: d(0), makine: d(0), kirilimsiz: d(0), toplam: d(0) };
  const kesifBazinda = revizyonlar.map((r) => {
    const b = toplamBilesen(agacKur(r.kalemler));
    butce = bilesenTopla(butce, b);
    return { kesifId: r.kesifId, kesifAd: r.kesif.ad, revizyonNo: r.revizyonNo, bilesen: b };
  });
  // Dolaylı maliyet: geçerli plan (ORAN kalemleri doğrudan bütçeye göre)
  const plan = await prisma.dolayliMaliyetPlani.findFirst({ where: { projeId, gecerliButce: true }, include: { kalemler: true } });
  const dolayli = plan ? dolayliToplam(plan.kalemler, plan.sureAy, butce.toplam) : d(0);
  const gerceklesen = await prisma.maliyetHareketi.groupBy({ by: ["bilesen"], where: { projeId }, _sum: { tutarTry: true } });
  const g = (b: string) => d(gerceklesen.find((x) => x.bilesen === b)?._sum.tutarTry ?? 0);
  const gercek = { malzeme: g("MALZEME"), iscilik: g("ISCILIK"), taseron: g("TASERON"), makine: g("MAKINE"), genelGider: g("GENEL_GIDER") };
  const gercekToplam = gercek.malzeme.add(gercek.iscilik).add(gercek.taseron).add(gercek.makine).add(gercek.genelGider);
  return { butce, dolayli, dolayliPlanNo: plan?.revizyonNo ?? null, butceToplam: butce.toplam.add(dolayli), kesifBazinda, gercek, gercekToplam };
}
