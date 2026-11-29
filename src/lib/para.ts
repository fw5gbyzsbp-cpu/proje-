import Decimal from "decimal.js";

/**
 * Para ve miktar hesapları. float KULLANILMAZ.
 * Bu dosya hem sunucuda hem istemcide (çevrimdışı) aynı sonucu üretir.
 */
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export type SayiGirdi = Decimal.Value | { toString(): string } | null | undefined;

export function d(v: SayiGirdi): Decimal {
  if (v === null || v === undefined || v === "") return new Decimal(0);
  if (Decimal.isDecimal(v)) return v as Decimal;
  if (typeof v === "number") return new Decimal(v);
  // Sistem içi değerler (Prisma Decimal, "1.125") olduğu gibi alınır.
  // Kullanıcı metni ("1.250,50") form doğrulamasında normalizeSayi ile çevrilir.
  const s = v.toString().trim();
  return new Decimal(/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(s) ? s : normalizeSayi(s));
}

/** "1.234,56" (TR) veya "1234.56" → "1234.56" */
export function normalizeSayi(s: string): string {
  const t = s.trim().replace(/\s/g, "").replace(/₺|TL/gi, "");
  if (t === "") return "0";
  if (t.includes(",") && t.includes(".")) {
    // son ayırıcı ondalıktır
    return t.lastIndexOf(",") > t.lastIndexOf(".")
      ? t.replace(/\./g, "").replace(",", ".")
      : t.replace(/,/g, "");
  }
  if (t.includes(",")) return t.replace(",", ".");
  // Türkçe binlik ayırıcı: "2.450" veya "1.250.000" → tam sayı
  if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(t)) return t.replace(/\./g, "");
  return t;
}

/** Kuruşa yuvarla (yarım yukarı) */
export const kurus = (v: SayiGirdi) => d(v).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
export const miktar3 = (v: SayiGirdi) => d(v).toDecimalPlaces(3, Decimal.ROUND_HALF_UP);

export interface KdvSonuc {
  tutar: Decimal;       // KDV hariç
  kdvTutari: Decimal;
  toplamTutar: Decimal; // KDV dahil
}

/** miktar × birimFiyat → KDV hariç tutar, KDV, KDV dahil toplam */
export function kdvHesapla(miktar: SayiGirdi, birimFiyat: SayiGirdi, kdvOrani: SayiGirdi): KdvSonuc {
  const tutar = kurus(d(miktar).mul(d(birimFiyat)));
  const kdvTutari = kurus(tutar.mul(d(kdvOrani)).div(100));
  return { tutar, kdvTutari, toplamTutar: tutar.add(kdvTutari) };
}

/** Tutarı KDV hariç/dahil ayrıştır (KDV dahil girilen fiyatlar için) */
export function kdvDahildenAyir(toplam: SayiGirdi, kdvOrani: SayiGirdi): KdvSonuc {
  const toplamTutar = kurus(toplam);
  const tutar = kurus(toplamTutar.div(d(1).add(d(kdvOrani).div(100))));
  return { tutar, kdvTutari: toplamTutar.sub(tutar), toplamTutar };
}

export function topla(degerler: SayiGirdi[]): Decimal {
  return degerler.reduce<Decimal>((t, v) => t.add(d(v)), new Decimal(0));
}

const tlFormat = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const miktarFormat = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 3 });

export function formatPara(v: SayiGirdi, paraBirimi: string = "TRY"): string {
  const sembol = paraBirimi === "TRY" ? "₺" : paraBirimi === "USD" ? "$" : paraBirimi === "EUR" ? "€" : paraBirimi;
  return `${tlFormat.format(d(v).toNumber())}\u00a0${sembol}`; // bölünmez boşluk: ₺ alt satıra kaymaz
}

export function formatMiktar(v: SayiGirdi): string {
  return miktarFormat.format(d(v).toNumber());
}

export function formatYuzde(v: SayiGirdi): string {
  return `%${miktarFormat.format(d(v).toDecimalPlaces(2).toNumber())}`;
}

export { Decimal };
