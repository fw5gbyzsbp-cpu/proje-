/**
 * Sözleşme ve hakediş hesapları (saf fonksiyonlar, veritabanı yok).
 *
 * Hakediş KÜMÜLATİF yöntemle hesaplanır (Türkiye'deki yaygın uygulama):
 *   Kümülatif iş tutarı   = Σ (kalemin bugüne kadarki toplam miktarı × birim fiyat) + bugüne kadarki ek işler
 *   Bu dönem iş tutarı    = Kümülatif iş tutarı − önceki hakedişin kümülatif iş tutarı
 *   KDV                   = (Bu dönem iş + fiyat farkı) × KDV oranı
 *   Kesintiler            = avans mahsubu + teminat + stopaj + KDV tevkifatı + diğer (ceza, malzeme…)
 *   Ödenecek net          = Bu dönem iş + fiyat farkı + KDV − kesintiler
 */
import type { KesintiTipi } from "@prisma/client";
import { Decimal, d, kurus, miktar3, type SayiGirdi } from "@/lib/para";

export const KESINTI_AD: Record<KesintiTipi, string> = {
  AVANS_MAHSUBU: "Avans mahsubu", TEMINAT: "Teminat kesintisi", STOPAJ: "Gelir vergisi stopajı", KDV_TEVKIFATI: "KDV tevkifatı",
  SGK: "SGK kesintisi", DAMGA_VERGISI: "Damga vergisi", CEZA: "Ceza", MALZEME_BEDELI: "Malzeme / hizmet bedeli", DIGER: "Diğer kesinti",
};

/** "2/10" → 0.2 ; boş / hatalı → 0 */
export function tevkifatOrani(s: string | null | undefined): Decimal {
  const m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(s ?? "");
  if (!m || Number(m[2]) === 0) return d(0);
  return d(m[1]).div(m[2]);
}

export interface HakedisKalemGirdi {
  sozlesmeKalemiId: string;
  birimFiyat: SayiGirdi;
  oncekiMiktar: SayiGirdi;   // önceki hakedişteki kümülatif miktar
  kumulatifMiktar: SayiGirdi; // bu hakedişe kadar toplam miktar
}

export interface HakedisGirdi {
  kalemler: HakedisKalemGirdi[];
  /** Kalem dışı, bu döneme ait ek iş tutarları (ör. taşeronun adam-gün puantajları) */
  ekIsTutari?: SayiGirdi;
  oncekiKumulatifIsTutari: SayiGirdi;
  oncekiEkIsTutari?: SayiGirdi;
  fiyatFarki?: SayiGirdi;
  kdvOrani: SayiGirdi;
  teminatOrani: SayiGirdi;
  avansMahsupOrani: SayiGirdi;
  stopajOrani: SayiGirdi;
  tevkifat?: string | null;
  /** Henüz mahsup edilmemiş avans (mahsup bunu aşamaz) */
  avansBakiyesi: SayiGirdi;
  /** Elle / otomatik eklenen diğer kesintiler (ceza, malzeme bedeli, taşeron kesintileri…) */
  digerKesintiler?: { tip: KesintiTipi; aciklama?: string | null; tutar: SayiGirdi }[];
}

export interface HakedisSonuc {
  kalemler: { sozlesmeKalemiId: string; oncekiMiktar: Decimal; buDonemMiktar: Decimal; kumulatifMiktar: Decimal; birimFiyat: Decimal; kumulatifTutar: Decimal; buDonemTutar: Decimal }[];
  kalemBuDonem: Decimal;
  ekIs: Decimal;
  kumulatifIsTutari: Decimal;
  oncekiIsTutari: Decimal;
  buDonemIsTutari: Decimal;
  fiyatFarki: Decimal;
  kdvTutari: Decimal;
  kesintiler: { tip: KesintiTipi; aciklama: string | null; oran: Decimal | null; tutar: Decimal }[];
  toplamKesinti: Decimal;
  odenecekNetTutar: Decimal;
}

export function hakedisHesapla(g: HakedisGirdi): HakedisSonuc {
  const kalemler = g.kalemler.map((k) => {
    const kum = miktar3(k.kumulatifMiktar);
    const onc = miktar3(k.oncekiMiktar);
    const bf = kurus(k.birimFiyat);
    const kumTutar = kurus(kum.mul(bf));
    const oncTutar = kurus(onc.mul(bf));
    return { sozlesmeKalemiId: k.sozlesmeKalemiId, oncekiMiktar: onc, buDonemMiktar: kum.sub(onc), kumulatifMiktar: kum, birimFiyat: bf, kumulatifTutar: kumTutar, buDonemTutar: kumTutar.sub(oncTutar) };
  });
  const kalemKum = kalemler.reduce((t, k) => t.add(k.kumulatifTutar), d(0));
  const ekIs = kurus(g.ekIsTutari ?? 0);
  const oncekiEk = kurus(g.oncekiEkIsTutari ?? 0);
  const kumulatifIsTutari = kalemKum.add(oncekiEk).add(ekIs);
  const oncekiIsTutari = kurus(g.oncekiKumulatifIsTutari);
  const buDonemIsTutari = kumulatifIsTutari.sub(oncekiIsTutari);
  const kalemBuDonem = buDonemIsTutari.sub(ekIs);
  const fiyatFarki = kurus(g.fiyatFarki ?? 0);
  const matrah = buDonemIsTutari.add(fiyatFarki);
  const kdvTutari = kurus(matrah.mul(d(g.kdvOrani).div(100)));

  const kesintiler: HakedisSonuc["kesintiler"] = [];
  const ekle = (tip: KesintiTipi, tutar: Decimal, oran: SayiGirdi | null, aciklama: string | null = null) => {
    if (tutar.gt(0)) kesintiler.push({ tip, aciklama, oran: oran === null ? null : d(oran), tutar });
  };
  if (buDonemIsTutari.gt(0)) {
    const avans = Decimal.min(kurus(buDonemIsTutari.mul(d(g.avansMahsupOrani).div(100))), kurus(g.avansBakiyesi));
    ekle("AVANS_MAHSUBU", avans, g.avansMahsupOrani);
    ekle("TEMINAT", kurus(buDonemIsTutari.mul(d(g.teminatOrani).div(100))), g.teminatOrani);
    ekle("STOPAJ", kurus(buDonemIsTutari.mul(d(g.stopajOrani).div(100))), g.stopajOrani);
  }
  const tev = tevkifatOrani(g.tevkifat);
  ekle("KDV_TEVKIFATI", kurus(kdvTutari.mul(tev)), null, g.tevkifat ? `${g.tevkifat} KDV tevkifatı` : null);
  for (const k of g.digerKesintiler ?? []) ekle(k.tip, kurus(k.tutar), null, k.aciklama ?? null);

  const toplamKesinti = kesintiler.reduce((t, k) => t.add(k.tutar), d(0));
  return {
    kalemler, kalemBuDonem, ekIs, kumulatifIsTutari, oncekiIsTutari, buDonemIsTutari, fiyatFarki, kdvTutari, kesintiler, toplamKesinti,
    odenecekNetTutar: matrah.add(kdvTutari).sub(toplamKesinti),
  };
}

/** Yeşil defter satırı miktarı: ölçüler girildiyse çarpım, değilse serbest miktar */
export function metrajMiktari(o: { adet?: SayiGirdi; en?: SayiGirdi; boy?: SayiGirdi; yukseklik?: SayiGirdi; miktar?: SayiGirdi }): Decimal | null {
  const olculer = [o.adet, o.en, o.boy, o.yukseklik].filter((x) => x !== null && x !== undefined && String(x) !== "");
  if (olculer.length) return miktar3(olculer.reduce((t: Decimal, x) => t.mul(d(x)), d(1)));
  if (o.miktar !== null && o.miktar !== undefined && String(o.miktar) !== "") return miktar3(o.miktar);
  return null;
}
