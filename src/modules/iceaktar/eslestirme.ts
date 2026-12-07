/**
 * Excel içe aktarma — başlık tanıma, tür tespiti ve satır çözümleme (saf fonksiyonlar, test edilir).
 * Eski şantiye Excel'lerindeki serbest başlıkları ("İrs. No", "Beton Cinsi", "Ø12"…) sistem alanlarına eşler.
 */
import { d, normalizeSayi, Decimal } from "@/lib/para";
import { DEMIR_CAPLARI } from "@/modules/malzemegiris/hesap";

export type Tur = "beton" | "demir" | "duvar";
export const TUR_AD: Record<Tur | "atla", string> = { beton: "Beton girişi", demir: "Demir girişi", duvar: "Bims / tuğla girişi", atla: "Bu sayfayı atla" };

export const ALANLAR: Record<Tur, Record<string, string>> = {
  beton: { tarih: "Tarih", saat: "Saat", irsaliyeNo: "İrsaliye no", plaka: "Plaka", tedarikci: "Tedarikçi", betonSinifi: "Beton sınıfı", miktarM3: "Miktar (m³)", dokumMahalli: "Döküm mahalli", birimFiyat: "Birim fiyat", tutar: "Tutar (KDV hariç)", kdvOrani: "KDV %", aciklama: "Açıklama" },
  demir: { tarih: "Tarih", irsaliyeNo: "İrsaliye no", plaka: "Plaka", tedarikci: "Tedarikçi", cap: "Çap", kg: "Miktar (kg)", ton: "Miktar (ton)", tonFiyati: "Ton fiyatı", tutar: "Tutar (KDV hariç)", kdvOrani: "KDV %", aciklama: "Açıklama", ...Object.fromEntries(DEMIR_CAPLARI.map((c) => [`cap_${c}`, `Ø${c} miktarı`])) },
  duvar: { tarih: "Tarih", irsaliyeNo: "İrsaliye no", plaka: "Plaka", tedarikci: "Tedarikçi", malzeme: "Malzeme", palet: "Palet", adet: "Adet", birimFiyat: "Birim fiyat (adet)", tutar: "Tutar (KDV hariç)", kdvOrani: "KDV %", aciklama: "Açıklama" },
};
export const ZORUNLU: Record<Tur, string[]> = { beton: ["tarih", "irsaliyeNo", "betonSinifi", "miktarM3"], demir: ["tarih", "irsaliyeNo"], duvar: ["tarih", "malzeme"] };

/** Başlık normalleştirme: küçük harf, Türkçe karakter sadeleştirme, boşluk ve noktalama silme */
export function sade(s: string): string {
  return s.toLocaleLowerCase("tr-TR").replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c")
    .replace(/³/g, "3").replace(/²/g, "2").replace(/[øφ∅]/g, "ø").replace(/[^a-z0-9ø%]/g, "");
}

const ESANLAMLI: Record<string, string[]> = {
  tarih: ["tarih", "gun", "date", "teslimtarihi", "irsaliyetarihi", "gelistarihi", "dokumtarihi", "giristarihi"],
  saat: ["saat", "gelissaati", "dokumsaati"],
  irsaliyeNo: ["irsaliye", "irsaliyeno", "irsno", "irs", "irsaliyenumarasi", "fisno", "fis", "sevkno", "sevkiyatno", "belgeno", "evrakno"],
  plaka: ["plaka", "arac", "aracplaka", "aracplakasi", "mikserplaka", "kamyon"],
  tedarikci: ["tedarikci", "firma", "satici", "tedarikcifirma", "santral", "cari", "unvan", "saticifirma", "uretici"],
  betonSinifi: ["sinif", "betonsinifi", "betoncinsi", "betonsinif", "betontipi", "cins", "sinifi", "betondayanimi", "dayanim", "beton"],
  miktarM3: ["m3", "miktarm3", "metrekup", "hacim", "gelenm3", "dokulenm3", "betonm3", "betonmiktari"],
  dokumMahalli: ["mahal", "dokummahalli", "dokumyeri", "dokulenyer", "yer", "blok", "mahalli", "imalat", "kisim", "bolum"],
  birimFiyat: ["birimfiyat", "bfiyat", "birimfiyati", "m3fiyati", "fiyat", "adetfiyati", "bf"],
  tutar: ["tutar", "toplam", "toplamtutar", "kdvharic", "tutarkdvharic", "kdvharictutar", "net", "nettutar", "bedel"],
  kdvOrani: ["kdv", "kdvorani", "kdv%", "kdvyuzde"],
  aciklama: ["aciklama", "not", "notlar", "aciklamalar"],
  cap: ["cap", "ø", "capmm", "demircapi", "fi", "q", "capi"],
  kg: ["kg", "miktarkg", "agirlik", "kilo", "agirlikkg", "net kg"],
  ton: ["ton", "miktarton", "agirlikton", "tonaj"],
  tonFiyati: ["tonfiyati", "tonfiyat", "birimfiyatton", "fiyatton", "tonbasi"],
  malzeme: ["malzeme", "malzemecinsi", "urun", "urunadi", "stok", "stokadi", "malzemeadi", "cinsi"],
  palet: ["palet", "paletadedi", "paletsayisi", "paletadet"],
  adet: ["adet", "miktaradet", "sayi", "adedi", "toplamadet"],
};

/** Demir geniş format sütunu: "Ø12", "12", "12mm", "fi12", "q12", "phi 12" → 12 */
export function capSutunu(baslik: string): number | null {
  const s = sade(baslik).replace(/^(ø|fi|phi|q|cap)/, "").replace(/mm$/, "").replace(/(kg|ton)$/, "");
  const n = Number(s);
  return (DEMIR_CAPLARI as readonly number[]).includes(n) ? n : null;
}

/** Tek başlığın bu türdeki alanı (yoksa null) */
export function alanBul(baslik: string, tur: Tur): string | null {
  if (!baslik?.trim()) return null;
  if (tur === "demir") { const c = capSutunu(baslik); if (c) return `cap_${c}`; }
  const s = sade(baslik);
  const izinli = Object.keys(ALANLAR[tur]);
  // 1) tam eşleşme
  for (const [alan, liste] of Object.entries(ESANLAMLI)) if (izinli.includes(alan) && liste.includes(s)) return alan;
  // 2) içeriyor (uzun eş anlamlı önce)
  const adaylar = Object.entries(ESANLAMLI).filter(([a]) => izinli.includes(a)).flatMap(([a, l]) => l.filter((x) => x.length >= 3).map((x) => [a, x] as const)).sort((a, b) => b[1].length - a[1].length);
  for (const [alan, x] of adaylar) if (s.includes(x)) return alan;
  return null;
}

/** Başlıklara göre türe ait eşleme (aynı alan iki kez atanmaz) */
export function eslestir(basliklar: string[], tur: Tur): (string | null)[] {
  const kullanilan = new Set<string>();
  return basliklar.map((b) => {
    const a = alanBul(b, tur);
    if (!a || kullanilan.has(a)) return null;
    kullanilan.add(a);
    return a;
  });
}

/** Sayfa türünü tahmin et: başlık + sayfa adı + veri içeriği puanı */
export function turTahmin(sayfaAdi: string, basliklar: string[], ornekMetin: string): { tur: Tur | null; puanlar: Record<Tur, number> } {
  const ad = sade(sayfaAdi), veri = sade(ornekMetin), b = basliklar.map(sade);
  const p: Record<Tur, number> = { beton: 0, demir: 0, duvar: 0 };
  if (/beton|mikser|dokum/.test(ad)) p.beton += 5;
  if (/demir|celik|donati/.test(ad)) p.demir += 5;
  if (/bims|tugla|gazbeton|briket|duvar/.test(ad)) p.duvar += 5;
  if (b.some((x) => /m3|metrekup|hacim/.test(x))) p.beton += 3;
  if (b.some((x) => /sinif|cins|dayanim/.test(x))) p.beton += 2;
  if (b.some((x) => /dokum|mahal/.test(x))) p.beton += 2;
  if (/\bc(16|20|25|30|35|40|45|50)\b/.test(ornekMetin.toLowerCase()) || /c(16|20|25|30|35|40)/.test(veri)) p.beton += 2;
  const capSayisi = basliklar.filter((x) => capSutunu(x)).length;
  if (capSayisi >= 2) p.demir += 3 + capSayisi;
  if (b.some((x) => x === "cap" || x.startsWith("cap") || x === "ø")) p.demir += 4;
  if (b.some((x) => /^(kg|ton)|tonaj|agirlik/.test(x))) p.demir += 2;
  if (b.some((x) => /palet/.test(x))) p.duvar += 4;
  if (b.some((x) => /^adet/.test(x))) p.duvar += 1;
  if (/bims|tugla|gazbeton|briket/.test(veri)) p.duvar += 4;
  const en = (Object.entries(p) as [Tur, number][]).sort((a, c) => c[1] - a[1])[0];
  return { tur: en[1] >= 3 ? en[0] : null, puanlar: p };
}

/** Excel hücre değeri → metin */
export function hucreMetni(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("result" in o) return hucreMetni(o.result);
    if ("richText" in o && Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((r) => r.text).join("");
    if ("text" in o) return String(o.text);
    if ("hyperlink" in o) return String(o.text ?? o.hyperlink);
    return "";
  }
  return String(v).trim();
}

/** Tarih: Date, Excel seri numarası, "12.03.2026", "12/03/2026", "2026-03-12" → "YYYY-MM-DD" */
export function tarihCoz(v: unknown): string | null {
  const ham = v && typeof v === "object" && !(v instanceof Date) && "result" in (v as object) ? (v as { result: unknown }).result : v;
  if (ham instanceof Date && !isNaN(ham.getTime())) return new Date(Date.UTC(ham.getUTCFullYear(), ham.getUTCMonth(), ham.getUTCDate())).toISOString().slice(0, 10);
  if (typeof ham === "number" && ham > 20000 && ham < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.round(ham) * 86_400_000).toISOString().slice(0, 10);
  const s = hucreMetni(ham);
  let m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/.exec(s);
  if (m) {
    const yil = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const t = new Date(Date.UTC(yil, Number(m[2]) - 1, Number(m[1])));
    return t.getUTCDate() === Number(m[1]) ? t.toISOString().slice(0, 10) : null;
  }
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** Sayı: Excel sayısı olduğu gibi; metin Türkçe biçimden ("1.250,50 ₺", "%20") */
export function sayiCoz(v: unknown): Decimal | null {
  const ham = v && typeof v === "object" && "result" in (v as object) ? (v as { result: unknown }).result : v;
  if (typeof ham === "number" && isFinite(ham)) return d(ham);
  const s = hucreMetni(ham).replace(/%/g, "").replace(/[a-zA-ZğüşıöçĞÜŞİÖÇ³²]+/g, "").trim();
  if (!s) return null;
  const n = normalizeSayi(s);
  return /^-?\d+(\.\d+)?$/.test(n) ? d(n) : null;
}

/** İlk 15 satır içinde en çok tanınan başlığı olan satırı başlık satırı say */
export function baslikSatiriBul(satirlar: unknown[][]): number {
  let en = 0, enPuan = -1;
  satirlar.slice(0, 15).forEach((r, i) => {
    const b = r.map(hucreMetni);
    const puan = (["beton", "demir", "duvar"] as Tur[]).reduce((t, tur) => Math.max(t, eslestir(b, tur).filter(Boolean).length), 0);
    if (puan > enPuan) { enPuan = puan; en = i; }
  });
  return en;
}
