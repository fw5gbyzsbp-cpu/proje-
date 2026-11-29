import { d, kurus, type SayiGirdi } from "@/lib/para";

/**
 * Birim fiyat bileşenleri. Herhangi bir bileşen girilmişse birim fiyat = bileşenler toplamı;
 * hiçbiri girilmemişse girilen birim fiyat "kırılımsız" kabul edilir.
 */
export function birimFiyatCoz(p: {
  birimFiyat?: SayiGirdi;
  malzeme?: SayiGirdi;
  iscilik?: SayiGirdi;
  taseron?: SayiGirdi;
  makine?: SayiGirdi;
}) {
  const malzeme = kurus(p.malzeme), iscilik = kurus(p.iscilik), taseron = kurus(p.taseron), makine = kurus(p.makine);
  const toplam = malzeme.add(iscilik).add(taseron).add(makine);
  const kirilimli = !toplam.isZero();
  const birimFiyat = kirilimli ? toplam : kurus(p.birimFiyat);
  const girilen = p.birimFiyat === undefined || p.birimFiyat === null || p.birimFiyat === "" ? null : kurus(p.birimFiyat);
  return {
    birimFiyat, malzeme, iscilik, taseron, makine, kirilimli,
    /** Kullanıcı hem birim fiyat hem bileşen girdi ve tutmuyorsa uyarı */
    uyari: kirilimli && girilen && !girilen.isZero() && !girilen.eq(toplam)
      ? `Bileşenler toplamı (${toplam.toFixed(2)}) girilen birim fiyattan (${girilen.toFixed(2)}) farklı; bileşen toplamı esas alındı.`
      : null,
  };
}

export const tutarHesapla = (miktar: SayiGirdi, birimFiyat: SayiGirdi) => kurus(d(miktar).mul(d(birimFiyat)));
