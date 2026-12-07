import { d, kdvHesapla, kurus, miktar3, Decimal, type SayiGirdi } from "@/lib/para";

export const DEMIR_CAPLARI = [8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32] as const;

/** Beton: m³ × m³ fiyatı, KDV kullanıcının girdiği oranla */
export function betonHesapla(miktarM3: SayiGirdi, birimFiyat: SayiGirdi, kdvOrani: SayiGirdi) {
  return kdvHesapla(miktar3(miktarM3), birimFiyat, kdvOrani);
}

/**
 * Demir: çap bazında kg girilir, fiyat TON üzerinden.
 * Her çapın tutarı ayrı yuvarlanır, başlık tutarı kalemlerin toplamıdır.
 */
export function demirHesapla(kalemler: { cap: number; kg: SayiGirdi; tonFiyati?: SayiGirdi }[], tonFiyati: SayiGirdi, kdvOrani: SayiGirdi) {
  const satirlar = kalemler
    .filter((k) => d(k.kg).gt(0))
    .map((k) => {
      const fiyat = k.tonFiyati !== undefined && k.tonFiyati !== null && k.tonFiyati !== "" ? d(k.tonFiyati) : d(tonFiyati);
      const kg = miktar3(k.kg);
      return { cap: k.cap, kg, tonFiyati: fiyat, tutar: kurus(kg.div(1000).mul(fiyat)) };
    });
  const toplamKg = satirlar.reduce((t, s) => t.add(s.kg), new Decimal(0));
  const tutar = satirlar.reduce((t, s) => t.add(s.tutar), new Decimal(0));
  const kdvTutari = kurus(tutar.mul(d(kdvOrani)).div(100));
  return { satirlar, toplamKg, tutar, kdvTutari, toplamTutar: tutar.add(kdvTutari) };
}

/** Bims/tuğla: adet girilmemişse palet × palet içeriği; fiyat ADET veya PALET üzerinden */
export function duvarHesapla(p: { paletAdedi?: SayiGirdi; adet?: SayiGirdi; paletIcerigi?: SayiGirdi; birim: "ADET" | "PALET"; birimFiyat: SayiGirdi; kdvOrani: SayiGirdi }) {
  const palet = d(p.paletAdedi);
  const adet = d(p.adet).gt(0) ? miktar3(p.adet) : miktar3(palet.mul(d(p.paletIcerigi)));
  const fiyatlanan = p.birim === "PALET" ? palet : adet;
  return { adet, ...kdvHesapla(fiyatlanan, p.birimFiyat, p.kdvOrani) };
}

/** İmalat ölçüsü: adet × en × boy × yükseklik (boş olanlar 1 sayılır) */
export function olcuMiktari(o: { adet?: SayiGirdi; en?: SayiGirdi; boy?: SayiGirdi; yukseklik?: SayiGirdi }): Decimal | null {
  const degerler = [o.adet, o.en, o.boy, o.yukseklik].filter((x) => x !== undefined && x !== null && x !== "");
  if (degerler.length === 0) return null;
  return miktar3(degerler.reduce<Decimal>((t, x) => t.mul(d(x)), new Decimal(1)));
}
