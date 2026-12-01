import { d, kurus, Decimal, type SayiGirdi } from "@/lib/para";
import type { AgacDugumu, KalemGirdi } from "@/modules/kesif/hesap";

export interface TeklifParametreleri {
  dogrudanMaliyet: SayiGirdi;
  dolayliMaliyet: SayiGirdi;
  riskOrani: SayiGirdi; // doğrudan maliyet üzerinden %
  karOrani: SayiGirdi;  // (doğrudan + dolaylı + risk) üzerinden %
  indirimTutari?: SayiGirdi;
}

export interface TeklifOzeti {
  dogrudan: Decimal;
  dolayli: Decimal;
  risk: Decimal;
  toplamMaliyet: Decimal;
  hedefKar: Decimal;
  indirim: Decimal;
  hedefBedel: Decimal;
  /** Doğrudan maliyet birim fiyatlarına uygulanacak çarpan */
  katsayi: Decimal;
}

/** Teklif bedeli = (Doğrudan + Dolaylı + Risk) × (1 + Kâr%) − İndirim */
export function teklifOzeti(p: TeklifParametreleri): TeklifOzeti {
  const dogrudan = kurus(p.dogrudanMaliyet);
  const dolayli = kurus(p.dolayliMaliyet);
  const risk = kurus(dogrudan.mul(d(p.riskOrani)).div(100));
  const toplamMaliyet = dogrudan.add(dolayli).add(risk);
  const hedefKar = kurus(toplamMaliyet.mul(d(p.karOrani)).div(100));
  const indirim = kurus(p.indirimTutari);
  const hedefBedel = toplamMaliyet.add(hedefKar).sub(indirim);
  const katsayi = dogrudan.isZero() ? new Decimal(1) : hedefBedel.div(dogrudan);
  return { dogrudan, dolayli, risk, toplamMaliyet, hedefKar, indirim, hedefBedel, katsayi };
}

export interface CetvelSatiri {
  kesifKalemiId: string;
  numara: string;
  grup: boolean;
  derinlik: number;
  pozNo: string | null;
  tanim: string;
  birim: string;
  miktar: Decimal;
  maliyetBirimFiyat: Decimal;
  teklifBirimFiyat: Decimal;
  tutar: Decimal;
}

type CetvelKalemi = KalemGirdi & { pozNo: string | null; tanim: string; birim: string };

/**
 * İşverene gidecek birim fiyatlı cetvel. Dolaylı + risk + kâr, maliyet birim
 * fiyatlarına katsayı ile orantılı dağıtılır. Birim fiyat kuruşa yuvarlandığı için
 * cetvel toplamı hedef bedelden birkaç kuruş sapabilir; nihai teklif bedeli
 * CETVEL TOPLAMIDIR (işverenin göreceği rakam) ve fark kâra yansıtılır.
 */
export function teklifCetveli<T extends CetvelKalemi>(agac: AgacDugumu<T>[], katsayi: Decimal): { satirlar: CetvelSatiri[]; toplam: Decimal } {
  const satirlar: CetvelSatiri[] = [];
  const gez = (dugumler: AgacDugumu<T>[]): Decimal =>
    dugumler.reduce((toplam, n) => {
      const k = n.kalem;
      if (k.grup) {
        const idx = satirlar.length;
        satirlar.push({ kesifKalemiId: k.id, numara: n.numara, grup: true, derinlik: n.derinlik, pozNo: null, tanim: k.tanim, birim: k.birim, miktar: d(0), maliyetBirimFiyat: d(0), teklifBirimFiyat: d(0), tutar: d(0) });
        const alt = gez(n.cocuklar);
        satirlar[idx].tutar = alt;
        return toplam.add(alt);
      }
      const maliyetBF = d(k.birimFiyat);
      const teklifBF = kurus(maliyetBF.mul(katsayi));
      const tutar = kurus(d(k.miktar).mul(teklifBF));
      satirlar.push({ kesifKalemiId: k.id, numara: n.numara, grup: false, derinlik: n.derinlik, pozNo: k.pozNo, tanim: k.tanim, birim: k.birim, miktar: d(k.miktar), maliyetBirimFiyat: maliyetBF, teklifBirimFiyat: teklifBF, tutar });
      return toplam.add(tutar);
    }, new Decimal(0));
  const toplam = gez(agac);
  return { satirlar, toplam };
}

/** Kâr marjı (satış üzerinden) = kâr / bedel */
export const karMarji = (kar: Decimal, bedel: Decimal) => (bedel.isZero() ? d(0) : kar.div(bedel).mul(100));
