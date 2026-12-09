/** İK hesapları (saf fonksiyonlar, test edilebilir). Tarihler UTC gece yarısı. */

const GUN = 86_400_000;

/** İş Kanunu 53. madde: kıdem yılına göre yıllık izin hakkı (yaş ≤18 veya ≥50 ise en az 20 gün). */
export function yillikIzinHakki(kidemYili: number, yas?: number | null): number {
  if (kidemYili < 1) return 0;
  let hak = kidemYili < 5 ? 14 : kidemYili < 15 ? 20 : 26;
  if (yas != null && (yas <= 18 || yas >= 50)) hak = Math.max(hak, 20);
  return hak;
}

/** İki tarih arasındaki tam yıl sayısı */
export function tamYil(bas: Date, bugun: Date): number {
  let y = bugun.getUTCFullYear() - bas.getUTCFullYear();
  if (bugun.getUTCMonth() < bas.getUTCMonth() || (bugun.getUTCMonth() === bas.getUTCMonth() && bugun.getUTCDate() < bas.getUTCDate())) y--;
  return Math.max(0, y);
}

/** İşe girişten bugüne hak edilen toplam yıllık izin (her tamamlanan yıl için o yılın hakkı) */
export function toplamYillikHak(iseGiris: Date | null, bugun: Date, dogum?: Date | null): number {
  if (!iseGiris) return 0;
  const yil = tamYil(iseGiris, bugun);
  let t = 0;
  for (let k = 1; k <= yil; k++) {
    const yildonumu = new Date(Date.UTC(iseGiris.getUTCFullYear() + k, iseGiris.getUTCMonth(), iseGiris.getUTCDate()));
    t += yillikIzinHakki(k, dogum ? tamYil(dogum, yildonumu) : null);
  }
  return t;
}

/** İzin günü: başlangıç–bitiş (dahil), pazar günleri (hafta tatili) sayılmaz */
export function izinGunu(bas: Date, bit: Date): number {
  if (bit < bas) return 0;
  let n = 0;
  for (let t = bas.getTime(); t <= bit.getTime(); t += GUN) if (new Date(t).getUTCDay() !== 0) n++;
  return n;
}

/** Bitişe kalan gün (negatif = süresi geçmiş) */
export function kalanGun(bitis: Date, bugun: Date): number {
  return Math.round((bitis.getTime() - bugun.getTime()) / GUN);
}

export function bugunUTC(): Date {
  const s = new Date();
  return new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()));
}
