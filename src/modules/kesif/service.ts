import "server-only";
import { prisma } from "@/lib/prisma";
import { d } from "@/lib/para";
import { agacKur, bilesenTopla, toplamBilesen, type Bilesenler } from "./hesap";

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
  const gerceklesen = await prisma.maliyetHareketi.groupBy({ by: ["bilesen"], where: { projeId }, _sum: { tutarTry: true } });
  const g = (b: string) => d(gerceklesen.find((x) => x.bilesen === b)?._sum.tutarTry ?? 0);
  const gercek = { malzeme: g("MALZEME"), iscilik: g("ISCILIK"), taseron: g("TASERON"), makine: g("MAKINE"), genelGider: g("GENEL_GIDER") };
  const gercekToplam = gercek.malzeme.add(gercek.iscilik).add(gercek.taseron).add(gercek.makine).add(gercek.genelGider);
  return { butce, kesifBazinda, gercek, gercekToplam };
}
