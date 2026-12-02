import type { Birim } from "@prisma/client";

export const BIRIM_ETIKET: Record<Birim, string> = {
  M2: "m²", M3: "m³", MT: "mt", TON: "ton", KG: "kg", ADET: "adet", PALET: "palet",
  LT: "lt", SAAT: "saat", GUN: "gün", AY: "ay", SET: "set", SEFER: "sefer", GOTURU: "götürü",
};

export const BIRIMLER = Object.keys(BIRIM_ETIKET) as Birim[];

/** Excel / serbest metin → Birim */
export function birimCoz(s: string | null | undefined): Birim | null {
  if (!s) return null;
  const t = s.toLocaleLowerCase("tr-TR").replace(/\s|\./g, "").replace("²", "2").replace("³", "3");
  const tablo: Record<string, Birim> = {
    m2: "M2", metrekare: "M2", m3: "M3", metreküp: "M3", mt: "MT", m: "MT", metre: "MT", mtül: "MT",
    ton: "TON", t: "TON", kg: "KG", adet: "ADET", ad: "ADET", palet: "PALET", lt: "LT", litre: "LT",
    saat: "SAAT", sa: "SAAT", gün: "GUN", gun: "GUN", ay: "AY", set: "SET", takım: "SET",
    götürü: "GOTURU", goturu: "GOTURU", gt: "GOTURU", sefer: "SEFER",
  };
  return tablo[t] ?? (Object.keys(BIRIM_ETIKET).includes(t.toUpperCase()) ? (t.toUpperCase() as Birim) : null);
}
