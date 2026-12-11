import "server-only";
import type { BolumDurumu, BolumSatisDurumu, BolumTipi, Prisma, TaksitTuru } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { d, type SayiGirdi } from "@/lib/para";
import type { OturumKullanicisi } from "@/modules/auth/oturum";
import { erisilebilirProjeIdleri, projeYetkisiVar } from "@/modules/yetki/guard";
import { tahsilatDagit } from "./hesap";

type Tx = Prisma.TransactionClient;

export const BOLUM_TIPI: Record<BolumTipi, string> = { DAIRE: "Daire", DUKKAN: "Dükkân", OFIS: "Ofis", DEPO: "Depo", OTOPARK: "Otopark", DIGER: "Diğer" };
export const BOLUM_DURUM: Record<BolumDurumu, { ad: string; renk: "gri" | "sari" | "yesil" | "mavi" | "kirmizi" | "turuncu"; hucre: string }> = {
  SATISTA: { ad: "Satışta", renk: "yesil", hucre: "bg-emerald-50 ring-emerald-300 text-emerald-900" },
  REZERVE: { ad: "Rezerve", renk: "sari", hucre: "bg-amber-50 ring-amber-300 text-amber-900" },
  SATILDI: { ad: "Satıldı", renk: "mavi", hucre: "bg-sky-100 ring-sky-400 text-sky-950" },
  ARSA_SAHIBI: { ad: "Arsa sahibi", renk: "turuncu", hucre: "bg-orange-50 ring-orange-300 text-orange-900" },
  SATIS_DISI: { ad: "Satış dışı", renk: "gri", hucre: "bg-slate-100 ring-slate-300 text-slate-600" },
};
export const SATIS_DURUM: Record<BolumSatisDurumu, { ad: string; renk: "gri" | "sari" | "yesil" | "mavi" | "kirmizi" }> = {
  REZERVE: { ad: "Rezerve", renk: "sari" }, SATILDI: { ad: "Satıldı", renk: "mavi" }, IPTAL: { ad: "İptal", renk: "gri" },
};
export const TAKSIT_TURU: Record<TaksitTuru, string> = { PESINAT: "Peşinat", TAKSIT: "Taksit", ARA_ODEME: "Ara ödeme", KREDI: "Banka kredisi" };
export const TAKSIT_DURUM = {
  ODENDI: { ad: "Ödendi", renk: "yesil" }, KISMI: { ad: "Kısmi", renk: "sari" }, GECIKTI: { ad: "Gecikti", renk: "kirmizi" }, BEKLIYOR: { ad: "Bekliyor", renk: "gri" },
} as const;

/** "Bodrum 2" → -2, "Zemin" → 0, "3" → 3, "Çatı" → 99 */
export function katSirasi(kat: string) {
  const k = kat.trim().toLocaleLowerCase("tr");
  const n = Number(k.replace(/[^\d-]/g, "")) || 0;
  if (k.startsWith("b") || k.startsWith("-")) return -Math.max(1, Math.abs(n));
  if (k.startsWith("z") || k === "0") return 0;
  if (k.startsWith("ç") || k.startsWith("c") || k.includes("çatı") || k.includes("dubleks")) return 99;
  return n;
}

export async function satisNo(tx: Tx) {
  const yil = new Date().getFullYear();
  const son = await tx.bolumSatisi.findFirst({ where: { no: { startsWith: `ST-${yil}-` } }, orderBy: { no: "desc" } });
  return `ST-${yil}-${String((son ? Number(son.no.slice(-4)) : 0) + 1).padStart(4, "0")}`;
}

export async function musteriKodu(tx: Tx) {
  const son = await tx.cari.findFirst({ where: { kod: { startsWith: "MUS-" } }, orderBy: { kod: "desc" } });
  return `MUS-${String((son ? Number(son.kod.slice(4)) || 0 : 0) + 1).padStart(4, "0")}`;
}

/** Aktif satışa göre bölüm durumunu ayarlar (arsa sahibi / satış dışı elle verilir, satış yokken korunur) */
export async function bolumDurumGuncelle(tx: Tx, bolumId: string) {
  const b = await tx.bagimsizBolum.findUniqueOrThrow({ where: { id: bolumId } });
  const aktif = await tx.bolumSatisi.findFirst({ where: { bolumId, durum: { not: "IPTAL" } } });
  const durum: BolumDurumu = aktif ? (aktif.durum === "SATILDI" ? "SATILDI" : "REZERVE") : b.durum === "SATILDI" || b.durum === "REZERVE" ? "SATISTA" : b.durum;
  if (durum !== b.durum) await tx.bagimsizBolum.update({ where: { id: bolumId }, data: { durum } });
}

/** Satışların tahsil durumu: taksitlere dağıtım, kalan, geciken */
export async function satisDurumlari(satisIdleri: string[], bugun = new Date()) {
  if (!satisIdleri.length) return new Map<string, ReturnType<typeof ozetle>>();
  const [taksitler, tahsil] = await Promise.all([
    prisma.satisTaksiti.findMany({ where: { satisId: { in: satisIdleri } } }),
    prisma.satisTahsilati.findMany({ where: { satisId: { in: satisIdleri } }, include: { finansHareketi: { select: { tutar: true } } } }),
  ]);
  return new Map(satisIdleri.map((id) => {
    const top = tahsil.filter((t) => t.satisId === id).reduce((s, t) => s.add(t.finansHareketi.tutar), d(0));
    return [id, ozetle(taksitler.filter((t) => t.satisId === id), top, bugun)];
  }));
}
function ozetle<T extends { id: string; tur: TaksitTuru; aciklama: string | null; vadeTarihi: Date; tutar: SayiGirdi; siraNo: number }>(taksitler: T[], tahsil: ReturnType<typeof d>, bugun: Date) {
  const satirlar = tahsilatDagit(taksitler, tahsil, bugun);
  const plan = satirlar.reduce((s, t) => s.add(d(t.tutar)), d(0));
  const geciken = satirlar.filter((t) => t.durum === "GECIKTI").reduce((s, t) => s.add(t.kalan), d(0));
  const sonraki = satirlar.find((t) => t.kalan.gt(0));
  return { satirlar, plan, tahsil, kalan: plan.sub(tahsil), geciken, gecikenAdet: satirlar.filter((t) => t.durum === "GECIKTI").length, sonraki };
}

export function satisProjeKosulu(u: OturumKullanicisi): Prisma.ProjeWhereInput {
  const ids = erisilebilirProjeIdleri(u);
  return { deletedAt: null, ...(ids === "TUMU" ? {} : { id: { in: ids } }) };
}

/** Kullanıcının satışını görebildiği projeler */
export async function satisProjeleri(u: OturumKullanicisi) {
  const projeler = await prisma.proje.findMany({ where: satisProjeKosulu(u), orderBy: { ad: "asc" }, select: { id: true, ad: true, kod: true } });
  return projeler.filter((p) => projeYetkisiVar(u, p.id, "satis:goruntule"));
}

/** Vadesi gelmiş / yaklaşan tahsil edilmemiş taksitler (alacak takibi) */
export async function alacaklar(projeIdleri: string[], bugun = new Date()) {
  const satislar = await prisma.bolumSatisi.findMany({
    where: { durum: { not: "IPTAL" }, bolum: { projeId: { in: projeIdleri } } },
    include: { bolum: { select: { id: true, kod: true, projeId: true, proje: { select: { ad: true } } } }, cari: { select: { id: true, unvan: true, telefon: true } } },
  });
  const durum = await satisDurumlari(satislar.map((s) => s.id), bugun);
  return satislar.flatMap((s) => durum.get(s.id)!.satirlar.filter((t) => t.kalan.gt(0)).map((t) => ({ ...t, satis: s })))
    .sort((a, b) => a.vadeTarihi.getTime() - b.vadeTarihi.getTime());
}
