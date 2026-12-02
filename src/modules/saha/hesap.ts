import { d, kurus, Decimal, type SayiGirdi } from "@/lib/para";

export type PuantajKodu =
  | "CALISTI" | "IZIN_UCRETLI" | "IZIN_UCRETSIZ" | "YILLIK_IZIN" | "RAPORLU" | "DEVAMSIZ" | "HAFTA_TATILI" | "RESMI_TATIL";

export const PUANTAJ_KODU: Record<PuantajKodu, { kisa: string; ad: string; renk: string }> = {
  CALISTI: { kisa: "Ç", ad: "Çalıştı", renk: "bg-emerald-100 text-emerald-800" },
  IZIN_UCRETLI: { kisa: "Üİ", ad: "Ücretli izin", renk: "bg-sky-100 text-sky-800" },
  YILLIK_IZIN: { kisa: "Yİ", ad: "Yıllık izin", renk: "bg-sky-100 text-sky-800" },
  IZIN_UCRETSIZ: { kisa: "ÜZ", ad: "Ücretsiz izin", renk: "bg-slate-200 text-slate-700" },
  RAPORLU: { kisa: "R", ad: "Raporlu", renk: "bg-amber-100 text-amber-800" },
  DEVAMSIZ: { kisa: "D", ad: "Devamsız", renk: "bg-red-100 text-red-700" },
  HAFTA_TATILI: { kisa: "HT", ad: "Hafta tatili", renk: "bg-slate-100 text-slate-600" },
  RESMI_TATIL: { kisa: "RT", ad: "Resmi tatil", renk: "bg-violet-100 text-violet-800" },
};

export interface UcretBilgisi {
  ucretTipi: "GUNLUK" | "SAATLIK" | "AYLIK";
  gunlukUcret?: SayiGirdi;
  saatlikUcret?: SayiGirdi;
  aylikUcret?: SayiGirdi;
  fazlaMesaiSaatUcreti?: SayiGirdi;
}

export interface Ayarlar {
  gunlukCalismaSaati: SayiGirdi; // ör. 9
  fazlaMesaiKatsayisi: SayiGirdi; // ör. 1.5
}

/** Personelin bir günlük yevmiyesi (aylıkta ay/30) */
export function yevmiye(u: UcretBilgisi, a: Ayarlar): Decimal {
  if (u.ucretTipi === "GUNLUK") return kurus(u.gunlukUcret);
  if (u.ucretTipi === "SAATLIK") return kurus(d(u.saatlikUcret).mul(d(a.gunlukCalismaSaati)));
  return kurus(d(u.aylikUcret).div(30));
}

/** Fazla mesai saat ücreti: kartta yazılıysa o, değilse (yevmiye / günlük saat) × katsayı */
export function mesaiSaatUcreti(u: UcretBilgisi, a: Ayarlar): Decimal {
  if (u.fazlaMesaiSaatUcreti !== null && u.fazlaMesaiSaatUcreti !== undefined && u.fazlaMesaiSaatUcreti !== "") return kurus(u.fazlaMesaiSaatUcreti);
  const saat = u.ucretTipi === "SAATLIK" ? d(u.saatlikUcret) : yevmiye(u, a).div(d(a.gunlukCalismaSaati));
  return kurus(saat.mul(d(a.fazlaMesaiKatsayisi)));
}

/**
 * Ücrete esas gün değeri.
 *  Çalıştı → girilen (1 / 0,5)
 *  Ücretli izin, yıllık izin, resmi tatil → 1
 *  Hafta tatili → aylık maaşlıda 1 (maaşa dahil), yevmiyelide 0
 *  Raporlu (SGK öder), ücretsiz izin, devamsız → 0
 */
export function ucretliGun(kod: PuantajKodu, girilenGun: SayiGirdi, ucretTipi: UcretBilgisi["ucretTipi"]): Decimal {
  switch (kod) {
    case "CALISTI": return d(girilenGun);
    case "IZIN_UCRETLI": case "YILLIK_IZIN": case "RESMI_TATIL": return d(1);
    case "HAFTA_TATILI": return ucretTipi === "AYLIK" ? d(1) : d(0);
    default: return d(0);
  }
}

export function puantajHesapla(p: { kod: PuantajKodu; gun: SayiGirdi; mesaiSaat: SayiGirdi }, u: UcretBilgisi, a: Ayarlar) {
  const y = yevmiye(u, a);
  const m = mesaiSaatUcreti(u, a);
  const gun = ucretliGun(p.kod, p.gun, u.ucretTipi);
  const mesai = p.kod === "CALISTI" ? d(p.mesaiSaat) : d(0);
  return { gunDegeri: gun, yevmiye: y, fazlaMesaiSaatUcreti: m, fazlaMesaiSaat: mesai, tutar: kurus(gun.mul(y).add(mesai.mul(m))) };
}

/** Ekipman: birim fiyat SAAT / GUN / SEFER / AY birimine göre hakediş miktarı */
export function ekipmanHesapla(e: { birim: string; birimFiyat: SayiGirdi }, p: { calismaSaati: SayiGirdi; seferSayisi?: SayiGirdi }) {
  const saat = d(p.calismaSaati);
  let miktar: Decimal;
  let fiyat = d(e.birimFiyat);
  switch (e.birim) {
    case "SAAT": miktar = saat; break;
    case "SEFER": miktar = d(p.seferSayisi); break;
    case "AY": miktar = saat.gt(0) ? d(1) : d(0); fiyat = kurus(fiyat.div(30)); break; // aylık kira → günlük pay
    default: miktar = saat.gt(0) ? d(1) : d(0); // GUN
  }
  return { hakedisMiktari: miktar, birimFiyat: fiyat, tutar: kurus(miktar.mul(fiyat)) };
}

/** Taşeron işçilik (adam-gün): kişi × gün × fiyat + mesai saat × (fiyat / günlük saat × katsayı) */
export function taseronIscilikHesapla(p: { kisiSayisi: SayiGirdi; gunDegeri: SayiGirdi; fazlaMesaiSaat: SayiGirdi; adamGunFiyati: SayiGirdi }, a: Ayarlar) {
  const adamGun = d(p.kisiSayisi).mul(d(p.gunDegeri));
  const mesaiUcret = kurus(d(p.adamGunFiyati).div(d(a.gunlukCalismaSaati)).mul(d(a.fazlaMesaiKatsayisi)));
  return { adamGun, mesaiSaatUcreti: mesaiUcret, tutar: kurus(adamGun.mul(d(p.adamGunFiyati)).add(d(p.fazlaMesaiSaat).mul(mesaiUcret))) };
}
