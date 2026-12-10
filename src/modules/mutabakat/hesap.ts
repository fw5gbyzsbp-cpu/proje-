/**
 * Taşeron malzeme mutabakatı (saf hesap, test edilebilir).
 *
 *   net verilen   = verilen − taşerondan iade
 *   teorik        = Σ (metraj × birim başına sarfiyat)       ← sözleşme kalemi normları
 *   izinli fire   = Σ (teorik × fire oranı)
 *   fazla kullanım = net verilen − teorik − izinli fire      (negatifse tasarruf)
 *   kümülatif kesinti = fazla > 0 ise fazla × birim fiyat
 *   bu mutabakatın kesintisi = kümülatif − önceki onaylı mutabakatlarda kesilen (eksiye düşmez)
 *
 * Mutabakat her zaman sözleşme başından dönem sonuna kadar kümülatif yapılır;
 * böylece bir dönemdeki tasarruf sonraki dönemin fazlasını dengeler.
 */
import { d, kurus, type SayiGirdi } from "@/lib/para";

export type NormGirdi = { malzemeId: string; metraj: SayiGirdi; birimBasinaMiktar: SayiGirdi; fireOrani: SayiGirdi };

/** Normlardan malzeme bazında teorik tüketim ve izinli fire */
export function teorikTuketim(normlar: NormGirdi[]) {
  const m = new Map<string, { teorik: ReturnType<typeof d>; fire: ReturnType<typeof d> }>();
  for (const n of normlar) {
    const t = d(n.metraj).mul(d(n.birimBasinaMiktar));
    const f = t.mul(d(n.fireOrani)).div(100);
    const x = m.get(n.malzemeId) ?? { teorik: d(0), fire: d(0) };
    m.set(n.malzemeId, { teorik: x.teorik.add(t), fire: x.fire.add(f) });
  }
  return m;
}

export type SatirGirdi = { verilen: SayiGirdi; iade: SayiGirdi; teorik: SayiGirdi; izinliFire: SayiGirdi; birimFiyat: SayiGirdi; oncekiKesinti: SayiGirdi };

export function mutabakatSatiri(g: SatirGirdi) {
  const net = d(g.verilen).sub(d(g.iade));
  const fazla = net.sub(d(g.teorik)).sub(d(g.izinliFire)).toDecimalPlaces(3);
  const kumulatif = fazla.gt(0) ? kurus(fazla.mul(d(g.birimFiyat))) : d(0);
  const kalan = kumulatif.sub(d(g.oncekiKesinti));
  return {
    net,
    fazlaKullanim: fazla,
    kumulatifKesinti: kumulatif,
    kesintiTutari: kalan.gt(0) ? kalan : d(0),
  };
}
