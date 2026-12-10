/**
 * İş programı hesapları (saf, test edilebilir). Günler UTC gün sayısı (tam sayı) olarak işlenir.
 *
 * Bağımlılık tipleri (gecikme = lag, negatif = lead):
 *   FS  sonraki, önceki bittikten sonra başlar      bas(s) ≥ bit(o) + 1 + lag
 *   SS  sonraki, önceki başladıktan sonra başlar     bas(s) ≥ bas(o) + lag
 *   FF  sonraki, önceki bittikten sonra biter        bit(s) ≥ bit(o) + lag
 *   SF  sonraki, önceki başladıktan sonra biter      bit(s) ≥ bas(o) + lag
 * Bitiş günü dahildir: bit = bas + süre − 1.
 *
 * İleri geçiş: öncülü olan aktivite en erken başlar (ASAP); öncülü olmayan kendi tarihinde kalır.
 * Geri geçiş: proje bitişinden geriye en geç bitiş; bolluk = en geç bitiş − bitiş. Bolluğu 0 olan kritik yoldadır.
 */
export type Tip = "FS" | "SS" | "FF" | "SF";
export type PlanAktivite = { id: string; bas: number; sure: number };
export type PlanBag = { oncekiId: string; sonrakiId: string; tip: Tip; gecikmeGun: number };
export type PlanSonuc = { bas: number; bit: number; gecBit: number; bolluk: number; kritik: boolean };

const GUN = 86_400_000;
export const gunNo = (t: Date) => Math.floor(t.getTime() / GUN);
export const gunTarih = (g: number) => new Date(g * GUN);

export class DonguHatasi extends Error {}

/** Bağımlılık grafında döngü var mı; varsa döngüdeki aktivite id'leri */
export function siralama(idler: string[], bag: PlanBag[]) {
  const giren = new Map(idler.map((id) => [id, 0]));
  const sonra = new Map<string, string[]>();
  for (const b of bag) {
    if (!giren.has(b.oncekiId) || !giren.has(b.sonrakiId)) continue;
    giren.set(b.sonrakiId, giren.get(b.sonrakiId)! + 1);
    sonra.set(b.oncekiId, [...(sonra.get(b.oncekiId) ?? []), b.sonrakiId]);
  }
  const kuyruk = idler.filter((id) => giren.get(id) === 0);
  const sira: string[] = [];
  while (kuyruk.length) {
    const id = kuyruk.shift()!;
    sira.push(id);
    for (const s of sonra.get(id) ?? []) {
      giren.set(s, giren.get(s)! - 1);
      if (giren.get(s) === 0) kuyruk.push(s);
    }
  }
  if (sira.length !== idler.length) throw new DonguHatasi("Bağımlılıklar döngü oluşturuyor (A → B → A).");
  return sira;
}

export function planla(akt: PlanAktivite[], bag: PlanBag[]): Map<string, PlanSonuc> {
  const A = new Map(akt.map((a) => [a.id, a]));
  const sira = siralama(akt.map((a) => a.id), bag);
  const bas = new Map<string, number>();
  const bit = new Map<string, number>();
  for (const id of sira) {
    const a = A.get(id)!;
    const sure = Math.max(1, a.sure);
    const oncul = bag.filter((b) => b.sonrakiId === id && A.has(b.oncekiId));
    let b = a.bas;
    if (oncul.length) {
      b = Math.max(...oncul.map((x) => {
        const ob = bas.get(x.oncekiId)!, oe = bit.get(x.oncekiId)!;
        switch (x.tip) {
          case "FS": return oe + 1 + x.gecikmeGun;
          case "SS": return ob + x.gecikmeGun;
          case "FF": return oe + x.gecikmeGun - sure + 1;
          case "SF": return ob + x.gecikmeGun - sure + 1;
        }
      }));
    }
    bas.set(id, b);
    bit.set(id, b + sure - 1);
  }
  const projeBit = akt.length ? Math.max(...bit.values()) : 0;
  const gecBit = new Map<string, number>();
  for (const id of [...sira].reverse()) {
    const sure = Math.max(1, A.get(id)!.sure);
    const ardil = bag.filter((b) => b.oncekiId === id && A.has(b.sonrakiId));
    let lf = projeBit;
    for (const x of ardil) {
      const sLf = gecBit.get(x.sonrakiId)!, sSure = Math.max(1, A.get(x.sonrakiId)!.sure);
      const sLs = sLf - sSure + 1;
      const k = x.tip === "FS" ? sLs - 1 - x.gecikmeGun
        : x.tip === "SS" ? sLs - x.gecikmeGun + sure - 1
        : x.tip === "FF" ? sLf - x.gecikmeGun
        : sLf - x.gecikmeGun + sure - 1;
      lf = Math.min(lf, k);
    }
    gecBit.set(id, lf);
  }
  return new Map(sira.map((id) => {
    const bolluk = gecBit.get(id)! - bit.get(id)!;
    return [id, { bas: bas.get(id)!, bit: bit.get(id)!, gecBit: gecBit.get(id)!, bolluk, kritik: bolluk <= 0 }];
  }));
}

/** Aktivitenin t gününde planlanan yüzdesi (doğrusal) */
export function planYuzde(bas: number, bit: number, t: number) {
  if (t < bas) return 0;
  if (t >= bit) return 100;
  return ((t - bas + 1) / (bit - bas + 1)) * 100;
}

/** Ağırlıklı ortalama yüzde; ağırlık toplamı 0 ise eşit ağırlık */
export function agirlikliYuzde(satirlar: { agirlik: number; yuzde: number }[]) {
  if (!satirlar.length) return 0;
  const top = satirlar.reduce((t, s) => t + s.agirlik, 0);
  if (top <= 0) return satirlar.reduce((t, s) => t + s.yuzde, 0) / satirlar.length;
  return satirlar.reduce((t, s) => t + s.agirlik * s.yuzde, 0) / top;
}
