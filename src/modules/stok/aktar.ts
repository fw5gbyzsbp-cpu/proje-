/** Saha girişlerinin (demir, bims) stoğa işlenmesi. "server-only" değil: seed/güncelleme betiği de kullanır. */
import type { Prisma, PrismaClient } from "@prisma/client";
import { d } from "../../lib/para";

type Tx = Prisma.TransactionClient;

/** Projenin şantiye deposu (yoksa oluşturur) */
export async function projeDeposu(tx: Tx, projeId: string) {
  const mevcut = await tx.depo.findFirst({ where: { projeId }, orderBy: { kod: "asc" } });
  if (mevcut) return mevcut;
  const p = await tx.proje.findUniqueOrThrow({ where: { id: projeId } });
  return tx.depo.create({ data: { projeId, kod: `DEPO-${p.kod}`, ad: `${p.ad} şantiye deposu` } });
}

/** Demir çapına göre stok kartı (kg) */
export async function demirMalzemesi(tx: Tx, cap: number) {
  const grup = await tx.malzemeGrubu.upsert({ where: { ad: "Demir" }, create: { ad: "Demir" }, update: {} });
  return tx.malzeme.upsert({ where: { kod: `DMR-${String(cap).padStart(2, "0")}` }, create: { kod: `DMR-${String(cap).padStart(2, "0")}`, ad: `Nervürlü demir Ø${cap}`, grupId: grup.id, birim: "KG" }, update: {} });
}

/** Saha demir girişi → şantiye deposuna çap bazında stok girişi */
export async function demirGirisiStoga(tx: Tx, demirGirisiId: string) {
  const k = await tx.demirGirisi.findUniqueOrThrow({ where: { id: demirGirisiId }, include: { kalemler: true } });
  const depo = k.depoId ? { id: k.depoId } : await projeDeposu(tx, k.projeId);
  if (!k.depoId) await tx.demirGirisi.update({ where: { id: k.id }, data: { depoId: depo.id } });
  for (const x of k.kalemler) {
    const m = await demirMalzemesi(tx, x.cap);
    const kgFiyat = d(x.birimFiyat ?? k.birimFiyat).div(1000);
    await tx.stokHareketi.create({ data: { depoId: depo.id, malzemeId: m.id, tip: "GIRIS", tarih: k.tarih, miktar: x.miktarKg, birimMaliyet: kgFiyat.toDecimalPlaces(4), kaynakTipi: "DEMIR_GIRISI", kaynakId: k.id, olusturanId: k.olusturanId, aciklama: `irs. ${k.irsaliyeNo}` } });
  }
}

/** Saha bims/tuğla girişi → şantiye deposuna adet olarak stok girişi */
export async function duvarGirisiStoga(tx: Tx, duvarGirisiId: string) {
  const k = await tx.duvarMalzemeGirisi.findUniqueOrThrow({ where: { id: duvarGirisiId } });
  const depo = k.depoId ? { id: k.depoId } : await projeDeposu(tx, k.projeId);
  if (!k.depoId) await tx.duvarMalzemeGirisi.update({ where: { id: k.id }, data: { depoId: depo.id } });
  const adetMaliyet = d(k.adet).gt(0) ? d(k.tutar).div(k.adet).toDecimalPlaces(4) : null;
  await tx.stokHareketi.create({ data: { depoId: depo.id, malzemeId: k.malzemeId, tip: "GIRIS", tarih: k.tarih, miktar: k.adet, birimMaliyet: adetMaliyet, kaynakTipi: "DUVAR_GIRISI", kaynakId: k.id, olusturanId: k.olusturanId, aciklama: k.irsaliyeNo ? `irs. ${k.irsaliyeNo}` : null } });
}

/** Stok modülünden önce girilmiş saha demir/bims kayıtlarını stoğa aktarır (tekrar çalıştırılabilir) */
export async function sahaGirisleriniStogaAktar(prisma: PrismaClient, projeId?: string) {
  const w = { deletedAt: null, ...(projeId ? { projeId } : {}) };
  const [demirler, duvarlar] = await Promise.all([prisma.demirGirisi.findMany({ where: w, select: { id: true } }), prisma.duvarMalzemeGirisi.findMany({ where: w, select: { id: true } })]);
  const var_ = new Set((await prisma.stokHareketi.findMany({ where: { kaynakTipi: { in: ["DEMIR_GIRISI", "DUVAR_GIRISI"] } }, select: { kaynakId: true }, distinct: ["kaynakId"] })).map((x) => x.kaynakId));
  let n = 0;
  for (const x of demirler) if (!var_.has(x.id)) { await prisma.$transaction((tx) => demirGirisiStoga(tx, x.id)); n++; }
  for (const x of duvarlar) if (!var_.has(x.id)) { await prisma.$transaction((tx) => duvarGirisiStoga(tx, x.id)); n++; }
  return n;
}

