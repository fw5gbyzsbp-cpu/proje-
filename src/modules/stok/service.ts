import "server-only";
import type { Prisma, StokHareketTipi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { d, type Decimal } from "@/lib/para";
import { IslemHatasi } from "@/modules/yetki/guard";
export { projeDeposu, demirMalzemesi, demirGirisiStoga, duvarGirisiStoga } from "./aktar";
import { sahaGirisleriniStogaAktar as aktar } from "./aktar";

/** Stok modülünden önce girilmiş / Excel'den aktarılmış saha demir-bims kayıtlarını stoğa işler */
export const sahaGirisleriniStogaAktar = (projeId?: string) => aktar(prisma, projeId);

type Tx = Prisma.TransactionClient;

export const HAREKET_AD: Record<StokHareketTipi, string> = {
  GIRIS: "Giriş", CIKIS: "Kullanım (çıkış)", TRANSFER_CIKIS: "Transfer (giden)", TRANSFER_GIRIS: "Transfer (gelen)", IADE: "Tedarikçiye iade", SAYIM_FARKI: "Sayım farkı",
};
/** Hareketin stok üzerindeki yönü. SAYIM_FARKI işaretli tutulur (+ fazla, − eksik). */
export const yon = (tip: StokHareketTipi) => (tip === "GIRIS" || tip === "TRANSFER_GIRIS" || tip === "SAYIM_FARKI" ? 1 : -1);
export const etkiliMiktar = (h: { tip: StokHareketTipi; miktar: Decimal.Value | { toString(): string } }) => d(h.miktar).mul(yon(h.tip));

export interface StokSatiri { depoId: string; malzemeId: string; miktar: Decimal; ortalamaMaliyet: Decimal | null; deger: Decimal | null; sonHareket: Date }

/**
 * Depo × malzeme stok miktarı ve ağırlıklı ortalama birim maliyet
 * (maliyetli girişlerden: GIRIS ve TRANSFER_GIRIS).
 */
export async function stokDurumu(where: Prisma.StokHareketiWhereInput = {}, tx: Tx | typeof prisma = prisma): Promise<StokSatiri[]> {
  const g = await tx.stokHareketi.groupBy({ by: ["depoId", "malzemeId", "tip"], where, _sum: { miktar: true }, _max: { tarih: true } });
  const maliyet = await tx.$queryRaw<{ depoId: string; malzemeId: string; tutar: string; miktar: string }[]>`
    select "depoId", "malzemeId", sum(miktar * "birimMaliyet")::text as tutar, sum(miktar)::text as miktar
    from stok_hareketleri where tip in ('GIRIS','TRANSFER_GIRIS') and "birimMaliyet" is not null group by 1, 2`;
  const m = new Map<string, StokSatiri>();
  for (const x of g) {
    const k = `${x.depoId}|${x.malzemeId}`;
    const s = m.get(k) ?? { depoId: x.depoId, malzemeId: x.malzemeId, miktar: d(0), ortalamaMaliyet: null, deger: null, sonHareket: x._max.tarih! };
    s.miktar = s.miktar.add(etkiliMiktar({ tip: x.tip, miktar: x._sum.miktar ?? 0 }));
    if (x._max.tarih! > s.sonHareket) s.sonHareket = x._max.tarih!;
    m.set(k, s);
  }
  for (const x of maliyet) {
    const s = m.get(`${x.depoId}|${x.malzemeId}`);
    if (s && d(x.miktar).gt(0)) { s.ortalamaMaliyet = d(x.tutar).div(x.miktar); s.deger = s.miktar.mul(s.ortalamaMaliyet).toDecimalPlaces(2); }
  }
  return [...m.values()];
}

/** Tek depo/malzeme mevcut miktarı (işlem içinde, kilitle birlikte kullanın) */
export async function mevcutMiktar(tx: Tx, depoId: string, malzemeId: string) {
  const g = await tx.stokHareketi.groupBy({ by: ["tip"], where: { depoId, malzemeId }, _sum: { miktar: true } });
  return g.reduce((t, x) => t.add(etkiliMiktar({ tip: x.tip, miktar: x._sum.miktar ?? 0 })), d(0));
}

/** Aynı depo+malzeme üzerinde eşzamanlı çıkışları sıraya sokar */
export async function stokKilidi(tx: Tx, depoId: string, malzemeId: string) {
  await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${depoId}), hashtext(${malzemeId}))`;
}

/** Çıkış öncesi yeterlilik kontrolü (eksiye düşürmez) */
export async function stokYeterli(tx: Tx, depoId: string, malzemeId: string, miktar: Decimal, ad: string, birim: string) {
  await stokKilidi(tx, depoId, malzemeId);
  const var_ = await mevcutMiktar(tx, depoId, malzemeId);
  if (var_.lt(miktar)) throw new IslemHatasi(`${ad}: depoda ${var_.toNumber().toLocaleString("tr-TR")} ${birim} var, ${miktar.toNumber().toLocaleString("tr-TR")} ${birim} çıkılamaz.`);
  return var_;
}

export async function ortalamaMaliyet(tx: Tx, depoId: string, malzemeId: string) {
  const r = await tx.$queryRaw<{ o: string | null }[]>`
    select (sum(miktar * "birimMaliyet") / nullif(sum(miktar), 0))::text as o from stok_hareketleri
    where "depoId" = ${depoId}::uuid and "malzemeId" = ${malzemeId}::uuid and tip in ('GIRIS','TRANSFER_GIRIS') and "birimMaliyet" is not null`;
  return r[0]?.o ? d(r[0].o) : null;
}

/** Kaynak belge silinince stok girişini geri al (o malzemeden çıkış yapılmışsa uyarı) */
export async function kaynakStokSil(tx: Tx, kaynakTipi: string, kaynakId: string) {
  const h = await tx.stokHareketi.findMany({ where: { kaynakTipi, kaynakId }, include: { malzeme: true } });
  for (const x of h) {
    await stokKilidi(tx, x.depoId, x.malzemeId);
    const kalan = (await mevcutMiktar(tx, x.depoId, x.malzemeId)).sub(etkiliMiktar(x));
    if (kalan.lt(0)) throw new IslemHatasi(`${x.malzeme.ad}: bu girişten sonra depodan çıkış yapılmış; silinirse stok eksiye düşer. Önce çıkışı/transferi düzeltin.`);
  }
  await tx.stokHareketi.deleteMany({ where: { kaynakTipi, kaynakId } });
}

/** Transfer numarası: TR-YYYY-0001 */
export async function transferNo(tx: Tx) {
  const yil = new Date().getUTCFullYear();
  await tx.$executeRaw`select pg_advisory_xact_lock(7340201, ${yil}::int)`;
  const son = await tx.depoTransferTalebi.findFirst({ where: { no: { startsWith: `TR-${yil}-` } }, orderBy: { no: "desc" } });
  return `TR-${yil}-${String((son ? Number(son.no.slice(-4)) : 0) + 1).padStart(4, "0")}`;
}
