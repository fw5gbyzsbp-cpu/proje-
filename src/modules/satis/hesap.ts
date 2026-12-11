/**
 * Satış hesapları (saf, test edilebilir).
 * Ödeme planı: peşinat + ara ödemeler + kredi + kalan tutarın eşit taksitleri. Kuruş farkı son taksite yazılır.
 * Tahsilat dağıtımı: toplam tahsilat taksitlere vade sırasıyla (en eski önce) dağıtılır.
 */
import { d, kurus, type SayiGirdi } from "@/lib/para";

export type TaksitTuru = "PESINAT" | "TAKSIT" | "ARA_ODEME" | "KREDI";
export type PlanSatiri = { tur: TaksitTuru; vade: Date; tutar: ReturnType<typeof d>; aciklama?: string };

/** Ay ekler; ayın günü hedef ayda yoksa ayın son gününe çeker (31 Ocak + 1 ay = 28/29 Şubat) */
export function ayEkle(t: Date, ay: number, gun = t.getUTCDate()) {
  const y = t.getUTCFullYear(), m = t.getUTCMonth() + ay;
  const son = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(gun, son)));
}

export type PlanGirdi = {
  toplam: SayiGirdi; // KDV dahil satış bedeli
  pesinat: SayiGirdi; pesinatTarihi: Date;
  taksitSayisi: number; ilkVade: Date; periyotAy: number;
  araOdemeler?: { tarih: Date; tutar: SayiGirdi }[];
  kredi?: { tarih: Date; tutar: SayiGirdi } | null;
};

export function odemePlani(g: PlanGirdi): PlanSatiri[] {
  const toplam = kurus(g.toplam), pesinat = kurus(g.pesinat ?? 0);
  const ara = (g.araOdemeler ?? []).filter((a) => d(a.tutar).gt(0));
  const kredi = g.kredi && d(g.kredi.tutar).gt(0) ? g.kredi : null;
  const sabit = pesinat.add(ara.reduce((t, a) => t.add(kurus(a.tutar)), d(0))).add(kredi ? kurus(kredi.tutar) : 0);
  if (sabit.gt(toplam)) throw new Error("Peşinat, ara ödeme ve kredi toplamı satış bedelini aşıyor.");
  const kalan = toplam.sub(sabit);
  if (kalan.gt(0) && g.taksitSayisi < 1) throw new Error("Kalan tutar için en az 1 taksit gerekir.");
  const satirlar: PlanSatiri[] = [];
  if (pesinat.gt(0)) satirlar.push({ tur: "PESINAT", vade: g.pesinatTarihi, tutar: pesinat, aciklama: "Peşinat" });
  if (kalan.gt(0)) {
    const n = g.taksitSayisi;
    const taksit = kalan.div(n).toDecimalPlaces(2, 1); // aşağı yuvarla; fark sona
    const gun = g.ilkVade.getUTCDate();
    for (let i = 0; i < n; i++) {
      const tutar = i === n - 1 ? kalan.sub(taksit.mul(n - 1)) : taksit;
      satirlar.push({ tur: "TAKSIT", vade: ayEkle(g.ilkVade, i * Math.max(1, g.periyotAy), gun), tutar, aciklama: `${i + 1}/${n}. taksit` });
    }
  }
  for (const a of ara) satirlar.push({ tur: "ARA_ODEME", vade: a.tarih, tutar: kurus(a.tutar), aciklama: "Ara ödeme" });
  if (kredi) satirlar.push({ tur: "KREDI", vade: kredi.tarih, tutar: kurus(kredi.tutar), aciklama: "Banka kredisi" });
  return satirlar.sort((a, b) => a.vade.getTime() - b.vade.getTime() || (a.tur === "PESINAT" ? -1 : 0));
}

export type DagitimSatiri<T> = T & { odenen: ReturnType<typeof d>; kalan: ReturnType<typeof d>; durum: "ODENDI" | "KISMI" | "GECIKTI" | "BEKLIYOR" };

/** Toplam tahsilatı vade sırasıyla dağıtır; bugünü geçmiş ve tam ödenmemiş taksit GECIKTI */
export function tahsilatDagit<T extends { vadeTarihi: Date; tutar: SayiGirdi; siraNo: number }>(taksitler: T[], tahsilat: SayiGirdi, bugun: Date): DagitimSatiri<T>[] {
  let kalanTahsil = d(tahsilat);
  const gun = Math.floor(bugun.getTime() / 86_400_000);
  return [...taksitler]
    .sort((a, b) => a.vadeTarihi.getTime() - b.vadeTarihi.getTime() || a.siraNo - b.siraNo)
    .map((t) => {
      const tutar = d(t.tutar);
      const odenen = kalanTahsil.gte(tutar) ? tutar : kalanTahsil.gt(0) ? kalanTahsil : d(0);
      kalanTahsil = kalanTahsil.sub(odenen);
      const kalan = tutar.sub(odenen);
      const vadeGecti = Math.floor(t.vadeTarihi.getTime() / 86_400_000) < gun;
      const durum = kalan.lte(0) ? "ODENDI" : vadeGecti ? "GECIKTI" : odenen.gt(0) ? "KISMI" : "BEKLIYOR";
      return { ...t, odenen, kalan, durum };
    });
}

/** KDV: satış fiyatı KDV hariç */
export function kdvHesapla(fiyat: SayiGirdi, oran: SayiGirdi) {
  const f = kurus(fiyat);
  const kdv = kurus(f.mul(d(oran)).div(100));
  return { fiyat: f, kdv, toplam: f.add(kdv) };
}
