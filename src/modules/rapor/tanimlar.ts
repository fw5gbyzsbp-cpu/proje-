import "server-only";
import { prisma } from "@/lib/prisma";
import { BIRIM_ETIKET } from "@/lib/birim";
import { PUANTAJ_KODU } from "@/modules/saha/hesap";

export type SutunTipi = "metin" | "tarih" | "miktar" | "para";
export interface Sutun { anahtar: string; baslik: string; tip: SutunTipi; fiyat?: boolean; toplam?: boolean; genislik?: number }
export type Satir = Record<string, string | number | Date | null>;
export interface RaporVerisi { satirlar: Satir[]; ozet: { etiket: string; deger: string; fiyat?: boolean }[] }

export interface RaporTanimi {
  baslik: string;
  aciklama: string;
  yetki: "saha:giris" | "satinalma:talep";
  sutunlar: Sutun[];
  /** Bu anahtara göre gruplanır, her grubun altında ara toplam */
  grupla: string;
  grupEtiketi: string;
  getir: (projeId: string, bas: Date, bit: Date) => Promise<RaporVerisi>;
}

const sayi = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const tr = (n: number, k = 3) => n.toLocaleString("tr-TR", { maximumFractionDigits: k });
const gunAnahtari = (t: Date) => t.toLocaleDateString("tr-TR", { timeZone: "UTC" });
const dagilim = (pairs: [string, number][], birim: string) => {
  const m = new Map<string, number>();
  for (const [k, v] of pairs) m.set(k, (m.get(k) ?? 0) + v);
  return [...m].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${tr(v)} ${birim}`).join(" · ") || "—";
};

export const RAPORLAR: Record<string, RaporTanimi> = {
  beton: {
    baslik: "Beton Raporu", aciklama: "Gelen transmikserler, sınıf ve döküm mahalli bazında", yetki: "saha:giris", grupla: "gun", grupEtiketi: "Gün",
    sutunlar: [
      { anahtar: "tarih", baslik: "Tarih", tip: "tarih", genislik: 11 }, { anahtar: "saat", baslik: "Saat", tip: "metin", genislik: 7 },
      { anahtar: "irsaliye", baslik: "İrsaliye No", tip: "metin", genislik: 13 }, { anahtar: "plaka", baslik: "Plaka", tip: "metin", genislik: 12 },
      { anahtar: "tedarikci", baslik: "Tedarikçi", tip: "metin", genislik: 24 }, { anahtar: "sinif", baslik: "Sınıf", tip: "metin", genislik: 8 },
      { anahtar: "mahal", baslik: "Döküm Mahalli", tip: "metin", genislik: 28 }, { anahtar: "m3", baslik: "Miktar (m³)", tip: "miktar", toplam: true, genislik: 12 },
      { anahtar: "birimFiyat", baslik: "m³ Fiyatı", tip: "para", fiyat: true, genislik: 13 }, { anahtar: "tutar", baslik: "Tutar (KDV hariç)", tip: "para", fiyat: true, toplam: true, genislik: 16 },
      { anahtar: "kdv", baslik: "KDV", tip: "para", fiyat: true, toplam: true, genislik: 13 }, { anahtar: "toplam", baslik: "KDV Dahil", tip: "para", fiyat: true, toplam: true, genislik: 16 },
    ],
    async getir(projeId, bas, bit) {
      const l = await prisma.betonGirisi.findMany({ where: { projeId, deletedAt: null, tarih: { gte: bas, lte: bit } }, include: { tedarikci: { select: { unvan: true } } }, orderBy: [{ tarih: "asc" }, { saat: "asc" }, { createdAt: "asc" }] });
      const m3 = l.reduce((t, k) => t + sayi(k.miktarM3), 0);
      return {
        satirlar: l.map((k) => ({ gun: gunAnahtari(k.tarih), tarih: k.tarih, saat: k.saat, irsaliye: k.irsaliyeNo, plaka: k.plaka, tedarikci: k.tedarikci?.unvan ?? null, sinif: k.betonSinifi, mahal: k.dokumMahalli, m3: sayi(k.miktarM3), birimFiyat: sayi(k.birimFiyat), tutar: sayi(k.tutar), kdv: sayi(k.kdvTutari), toplam: sayi(k.toplamTutar) })),
        ozet: [
          { etiket: "Mikser", deger: String(l.length) }, { etiket: "Toplam beton", deger: `${tr(m3)} m³` },
          { etiket: "Sınıf dağılımı", deger: dagilim(l.map((k) => [k.betonSinifi, sayi(k.miktarM3)]), "m³") },
          { etiket: "Tutar (KDV hariç)", deger: `${tr(l.reduce((t, k) => t + sayi(k.tutar), 0), 2)} ₺`, fiyat: true },
        ],
      };
    },
  },
  demir: {
    baslik: "Demir Raporu", aciklama: "İrsaliye ve çap bazında gelen demir", yetki: "saha:giris", grupla: "irsaliyeGrup", grupEtiketi: "İrsaliye",
    sutunlar: [
      { anahtar: "tarih", baslik: "Tarih", tip: "tarih", genislik: 11 }, { anahtar: "irsaliye", baslik: "İrsaliye No", tip: "metin", genislik: 13 },
      { anahtar: "plaka", baslik: "Plaka", tip: "metin", genislik: 12 }, { anahtar: "tedarikci", baslik: "Tedarikçi", tip: "metin", genislik: 24 },
      { anahtar: "cap", baslik: "Çap", tip: "metin", genislik: 7 }, { anahtar: "kg", baslik: "Miktar (kg)", tip: "miktar", toplam: true, genislik: 12 },
      { anahtar: "tonFiyati", baslik: "Ton Fiyatı", tip: "para", fiyat: true, genislik: 13 }, { anahtar: "tutar", baslik: "Tutar (KDV hariç)", tip: "para", fiyat: true, toplam: true, genislik: 16 },
    ],
    async getir(projeId, bas, bit) {
      const l = await prisma.demirGirisi.findMany({ where: { projeId, deletedAt: null, tarih: { gte: bas, lte: bit } }, include: { kalemler: { orderBy: { cap: "asc" } }, tedarikci: { select: { unvan: true } } }, orderBy: [{ tarih: "asc" }, { createdAt: "asc" }] });
      const satirlar = l.flatMap((g) => g.kalemler.map((k) => ({ irsaliyeGrup: `${gunAnahtari(g.tarih)} · ${g.irsaliyeNo}`, tarih: g.tarih, irsaliye: g.irsaliyeNo, plaka: g.plaka, tedarikci: g.tedarikci?.unvan ?? null, cap: `Ø${k.cap}`, kg: sayi(k.miktarKg), tonFiyati: sayi(k.birimFiyat ?? g.birimFiyat), tutar: sayi(k.tutar) })));
      const kg = satirlar.reduce((t, s) => t + (s.kg as number), 0);
      return {
        satirlar,
        ozet: [
          { etiket: "İrsaliye", deger: String(l.length) }, { etiket: "Toplam demir", deger: `${tr(kg / 1000)} ton` },
          { etiket: "Çap dağılımı", deger: dagilim(satirlar.map((s) => [s.cap, (s.kg as number) / 1000]), "t") },
          { etiket: "Tutar (KDV hariç)", deger: `${tr(satirlar.reduce((t, s) => t + (s.tutar as number), 0), 2)} ₺`, fiyat: true },
        ],
      };
    },
  },
  duvar: {
    baslik: "Bims / Tuğla Raporu", aciklama: "Gelen duvar malzemeleri", yetki: "saha:giris", grupla: "malzeme", grupEtiketi: "Malzeme",
    sutunlar: [
      { anahtar: "tarih", baslik: "Tarih", tip: "tarih", genislik: 11 }, { anahtar: "irsaliye", baslik: "İrsaliye No", tip: "metin", genislik: 13 },
      { anahtar: "plaka", baslik: "Plaka", tip: "metin", genislik: 12 }, { anahtar: "tedarikci", baslik: "Tedarikçi", tip: "metin", genislik: 24 },
      { anahtar: "malzeme", baslik: "Malzeme", tip: "metin", genislik: 24 }, { anahtar: "palet", baslik: "Palet", tip: "miktar", toplam: true, genislik: 9 },
      { anahtar: "adet", baslik: "Adet", tip: "miktar", toplam: true, genislik: 10 }, { anahtar: "birimFiyat", baslik: "Birim Fiyat", tip: "para", fiyat: true, genislik: 12 },
      { anahtar: "tutar", baslik: "Tutar (KDV hariç)", tip: "para", fiyat: true, toplam: true, genislik: 16 },
    ],
    async getir(projeId, bas, bit) {
      const l = await prisma.duvarMalzemeGirisi.findMany({ where: { projeId, deletedAt: null, tarih: { gte: bas, lte: bit } }, include: { malzeme: true, tedarikci: { select: { unvan: true } } }, orderBy: [{ tarih: "asc" }, { createdAt: "asc" }] });
      return {
        satirlar: l.map((k) => ({ tarih: k.tarih, irsaliye: k.irsaliyeNo, plaka: k.plaka, tedarikci: k.tedarikci?.unvan ?? null, malzeme: k.malzeme.ad, palet: sayi(k.paletAdedi), adet: sayi(k.adet), birimFiyat: sayi(k.birimFiyat), tutar: sayi(k.tutar) })),
        ozet: [
          { etiket: "Giriş", deger: String(l.length) },
          { etiket: "Malzeme dağılımı", deger: dagilim(l.map((k) => [k.malzeme.ad, sayi(k.adet)]), "adet") },
          { etiket: "Tutar (KDV hariç)", deger: `${tr(l.reduce((t, k) => t + sayi(k.tutar), 0), 2)} ₺`, fiyat: true },
        ],
      };
    },
  },
  imalat: {
    baslik: "İmalat Raporu", aciklama: "Yapılan işler, keşif kalemi bazında", yetki: "saha:giris", grupla: "isKalemi", grupEtiketi: "İş kalemi",
    sutunlar: [
      { anahtar: "tarih", baslik: "Tarih", tip: "tarih", genislik: 11 }, { anahtar: "isKalemi", baslik: "İş Kalemi", tip: "metin", genislik: 36 },
      { anahtar: "mahal", baslik: "Mahal", tip: "metin", genislik: 22 }, { anahtar: "ekip", baslik: "Ekip / Taşeron", tip: "metin", genislik: 22 },
      { anahtar: "olcu", baslik: "Ölçü", tip: "metin", genislik: 18 }, { anahtar: "miktar", baslik: "Miktar", tip: "miktar", toplam: true, genislik: 11 },
      { anahtar: "birim", baslik: "Birim", tip: "metin", genislik: 7 },
    ],
    async getir(projeId, bas, bit) {
      const l = await prisma.imalatKaydi.findMany({ where: { projeId, deletedAt: null, tarih: { gte: bas, lte: bit } }, include: { taseron: { select: { unvan: true } } }, orderBy: [{ tarih: "asc" }, { createdAt: "asc" }] });
      return {
        satirlar: l.map((k) => ({ tarih: k.tarih, isKalemi: k.tanim, mahal: k.mahal, ekip: k.taseron?.unvan ?? "Kendi ekibimiz", olcu: [k.olcuAdet, k.olcuEn, k.olcuBoy, k.olcuYukseklik].filter((x) => x !== null).map((x) => tr(sayi(x))).join(" × ") || null, miktar: sayi(k.miktar), birim: BIRIM_ETIKET[k.birim] })),
        ozet: [{ etiket: "Kayıt", deger: String(l.length) }, { etiket: "İş kalemi", deger: String(new Set(l.map((k) => k.tanim)).size) }],
      };
    },
  },
  ekipman: {
    baslik: "Ekipman Raporu", aciklama: "İş makinesi ve araç çalışma saatleri", yetki: "saha:giris", grupla: "ekipman", grupEtiketi: "Ekipman",
    sutunlar: [
      { anahtar: "tarih", baslik: "Tarih", tip: "tarih", genislik: 11 }, { anahtar: "ekipman", baslik: "Ekipman", tip: "metin", genislik: 30 },
      { anahtar: "firma", baslik: "Firma", tip: "metin", genislik: 22 }, { anahtar: "calisma", baslik: "Çalışma (sa)", tip: "miktar", toplam: true, genislik: 11 },
      { anahtar: "sefer", baslik: "Sefer", tip: "miktar", toplam: true, genislik: 8 }, { anahtar: "bekleme", baslik: "Bekleme (sa)", tip: "miktar", toplam: true, genislik: 11 },
      { anahtar: "ariza", baslik: "Arıza (sa)", tip: "miktar", toplam: true, genislik: 10 }, { anahtar: "yakit", baslik: "Yakıt (lt)", tip: "miktar", toplam: true, genislik: 10 },
      { anahtar: "not", baslik: "Not", tip: "metin", genislik: 24 }, { anahtar: "tutar", baslik: "Tutar", tip: "para", fiyat: true, toplam: true, genislik: 14 },
    ],
    async getir(projeId, bas, bit) {
      const l = await prisma.ekipmanPuantaji.findMany({ where: { projeId, deletedAt: null, tarih: { gte: bas, lte: bit } }, include: { ekipman: { include: { cari: { select: { unvan: true } } } } }, orderBy: [{ tarih: "asc" }] });
      return {
        satirlar: l.map((k) => ({ tarih: k.tarih, ekipman: `${k.ekipman.ad}${k.ekipman.plakaSeriNo ? ` (${k.ekipman.plakaSeriNo})` : ""}`, firma: k.ekipman.cari?.unvan ?? "Öz mal", calisma: sayi(k.calismaSaati), sefer: sayi(k.seferSayisi), bekleme: sayi(k.beklemeSaati), ariza: sayi(k.arizaSaati), yakit: sayi(k.yakitLt), not: k.aciklama, tutar: sayi(k.tutar) })),
        ozet: [{ etiket: "Toplam çalışma", deger: `${tr(l.reduce((t, k) => t + sayi(k.calismaSaati), 0))} saat` }, { etiket: "Tutar", deger: `${tr(l.reduce((t, k) => t + sayi(k.tutar), 0), 2)} ₺`, fiyat: true }],
      };
    },
  },
  taseron: {
    baslik: "Taşeron Raporu", aciklama: "Adam-gün işçilik ve kesintiler", yetki: "saha:giris", grupla: "taseron", grupEtiketi: "Taşeron",
    sutunlar: [
      { anahtar: "tarih", baslik: "Tarih", tip: "tarih", genislik: 11 }, { anahtar: "taseron", baslik: "Taşeron", tip: "metin", genislik: 26 },
      { anahtar: "tur", baslik: "Tür", tip: "metin", genislik: 10 }, { anahtar: "aciklama", baslik: "Ekip / Açıklama", tip: "metin", genislik: 30 },
      { anahtar: "adamGun", baslik: "Adam-gün", tip: "miktar", toplam: true, genislik: 10 }, { anahtar: "tutar", baslik: "Tutar (kesinti eksi)", tip: "para", fiyat: true, toplam: true, genislik: 18 },
    ],
    async getir(projeId, bas, bit) {
      const [is, ks] = await Promise.all([
        prisma.taseronIscilikPuantaji.findMany({ where: { projeId, deletedAt: null, tarih: { gte: bas, lte: bit } }, include: { taseron: { select: { unvan: true } }, meslek: true } }),
        prisma.taseronKesintisi.findMany({ where: { projeId, deletedAt: null, tarih: { gte: bas, lte: bit } }, include: { taseron: { select: { unvan: true } } } }),
      ]);
      const satirlar: Satir[] = [
        ...is.map((k) => ({ tarih: k.tarih, taseron: k.taseron.unvan, tur: "İşçilik", aciklama: `${k.meslek?.ad ?? "Ekip"} · ${k.kisiSayisi} kişi${k.mahal ? ` · ${k.mahal}` : ""}`, adamGun: k.kisiSayisi * sayi(k.gunDegeri), tutar: sayi(k.tutar) })),
        ...ks.map((k) => ({ tarih: k.tarih, taseron: k.taseron.unvan, tur: "Kesinti", aciklama: k.aciklama, adamGun: null, tutar: -sayi(k.tutar) })),
      ].sort((a, b) => (a.tarih as Date).getTime() - (b.tarih as Date).getTime());
      return { satirlar, ozet: [{ etiket: "Toplam adam-gün", deger: tr(satirlar.reduce((t, s) => t + sayi(s.adamGun), 0)) }, { etiket: "Net tutar", deger: `${tr(satirlar.reduce((t, s) => t + sayi(s.tutar), 0), 2)} ₺`, fiyat: true }] };
    },
  },
  puantaj: {
    baslik: "Personel Puantaj Raporu", aciklama: "Kişi bazında çalışma günleri", yetki: "saha:giris", grupla: "personel", grupEtiketi: "Personel",
    sutunlar: [
      { anahtar: "tarih", baslik: "Tarih", tip: "tarih", genislik: 11 }, { anahtar: "personel", baslik: "Personel", tip: "metin", genislik: 24 },
      { anahtar: "meslek", baslik: "Meslek", tip: "metin", genislik: 14 }, { anahtar: "firma", baslik: "Firma", tip: "metin", genislik: 22 },
      { anahtar: "durum", baslik: "Durum", tip: "metin", genislik: 14 }, { anahtar: "gun", baslik: "Gün", tip: "miktar", toplam: true, genislik: 7 },
      { anahtar: "mesai", baslik: "Mesai (sa)", tip: "miktar", toplam: true, genislik: 10 }, { anahtar: "tutar", baslik: "Tutar", tip: "para", fiyat: true, toplam: true, genislik: 13 },
    ],
    async getir(projeId, bas, bit) {
      const l = await prisma.puantaj.findMany({ where: { projeId, deletedAt: null, tarih: { gte: bas, lte: bit } }, include: { personel: { include: { meslek: true, taseron: { select: { unvan: true } } } } }, orderBy: [{ tarih: "asc" }] });
      l.sort((a, b) => a.personel.adSoyad.localeCompare(b.personel.adSoyad, "tr") || a.tarih.getTime() - b.tarih.getTime());
      return {
        satirlar: l.map((k) => ({ tarih: k.tarih, personel: k.personel.adSoyad, meslek: k.personel.meslek.ad, firma: k.personel.taseron?.unvan ?? "Kadrolu", durum: PUANTAJ_KODU[k.durum].ad, gun: k.durum === "CALISTI" ? sayi(k.gunDegeri) : 0, mesai: sayi(k.fazlaMesaiSaat), tutar: sayi(k.tutar) })),
        ozet: [{ etiket: "Kişi", deger: String(new Set(l.map((k) => k.personelId)).size) }, { etiket: "Toplam çalışılan gün", deger: tr(l.filter((k) => k.durum === "CALISTI").reduce((t, k) => t + sayi(k.gunDegeri), 0)) }, { etiket: "Tutar", deger: `${tr(l.reduce((t, k) => t + sayi(k.tutar), 0), 2)} ₺`, fiyat: true }],
      };
    },
  },
  satinalma: {
    baslik: "Satın Alma Teslim Raporu", aciklama: "Siparişlerden teslim alınan malzeme ve hizmetler", yetki: "satinalma:talep", grupla: "tedarikci", grupEtiketi: "Tedarikçi",
    sutunlar: [
      { anahtar: "tarih", baslik: "Tarih", tip: "tarih", genislik: 11 }, { anahtar: "irsaliye", baslik: "İrsaliye No", tip: "metin", genislik: 13 },
      { anahtar: "siparis", baslik: "Sipariş", tip: "metin", genislik: 14 }, { anahtar: "tedarikci", baslik: "Tedarikçi", tip: "metin", genislik: 24 },
      { anahtar: "kalem", baslik: "Kalem", tip: "metin", genislik: 30 }, { anahtar: "miktar", baslik: "Miktar", tip: "miktar", genislik: 10 },
      { anahtar: "birim", baslik: "Birim", tip: "metin", genislik: 7 }, { anahtar: "birimFiyat", baslik: "Birim Fiyat", tip: "para", fiyat: true, genislik: 12 },
      { anahtar: "tutar", baslik: "Tutar (KDV hariç)", tip: "para", fiyat: true, toplam: true, genislik: 16 },
    ],
    async getir(projeId, bas, bit) {
      const l = await prisma.irsaliye.findMany({ where: { siparis: { projeId }, tarih: { gte: bas, lte: bit } }, include: { kalemler: true, siparis: { select: { no: true } }, tedarikci: { select: { unvan: true } } }, orderBy: [{ tarih: "asc" }] });
      const satirlar = l.flatMap((i) => i.kalemler.map((k) => ({ tarih: i.tarih, irsaliye: i.irsaliyeNo, siparis: i.siparis?.no ?? null, tedarikci: i.tedarikci.unvan, kalem: k.tanim, miktar: sayi(k.miktar), birim: k.birim ? BIRIM_ETIKET[k.birim] : null, birimFiyat: sayi(k.birimFiyat), tutar: Math.round(sayi(k.miktar) * sayi(k.birimFiyat) * 100) / 100 })));
      return { satirlar, ozet: [{ etiket: "Teslimat", deger: String(l.length) }, { etiket: "Tutar (KDV hariç)", deger: `${tr(satirlar.reduce((t, s) => t + s.tutar, 0), 2)} ₺`, fiyat: true }] };
    },
  },
};

export function raporAraligi(bas?: string, bit?: string) {
  const gecerli = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
  const bugun = new Date().toISOString().slice(0, 10);
  const b = gecerli(bas) ?? `${bugun.slice(0, 7)}-01`;
  const e = gecerli(bit) ?? bugun;
  return { basStr: b, bitStr: e, bas: new Date(`${b}T00:00:00Z`), bit: new Date(`${e}T00:00:00Z`) };
}

/** Satırları grupla anahtarına göre sırayı koruyarak gruplar */
export function grupla(satirlar: Satir[], anahtar: string) {
  const gruplar: { ad: string; satirlar: Satir[] }[] = [];
  for (const s of satirlar) {
    const ad = String(s[anahtar] ?? "—");
    const g = gruplar.find((x) => x.ad === ad);
    if (g) g.satirlar.push(s); else gruplar.push({ ad, satirlar: [s] });
  }
  return gruplar;
}
