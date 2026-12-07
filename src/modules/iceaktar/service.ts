import "server-only";
import ExcelJS from "exceljs";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { d, kurus, Decimal } from "@/lib/para";
import { maliyetYaz } from "@/modules/saha/service";
import { betonHesapla, demirHesapla, duvarHesapla, DEMIR_CAPLARI } from "@/modules/malzemegiris/hesap";
import { ALANLAR, baslikSatiriBul, eslestir, hucreMetni, sayiCoz, tarihCoz, turTahmin, ZORUNLU, type Tur } from "./eslestirme";

export const MAKS_SATIR = 5000;

export interface SayfaAyari { tur: Tur | "atla"; kolonlar: (string | null)[]; capBirim: "kg" | "ton" }
export type Ayarlar = Record<number, Partial<SayfaAyari>>;

export interface Kayit { satirNo: number; deger: Record<string, string>; hata: string | null; mukerrer?: boolean }
export interface SayfaSonucu {
  indeks: number; ad: string; baslikSatiri: number; basliklar: string[]; ornekler: string[];
  tahmin: Tur | null; ayar: SayfaAyari; kayitlar: Kayit[];
}

/** Excel dosyasını oku → her sayfa için başlık, otomatik eşleme ve çözümlenmiş kayıtlar */
export async function dosyaCozumle(buf: Buffer, ayarlar: Ayarlar = {}, varsayilanKdv = "20"): Promise<SayfaSonucu[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const sonuc: SayfaSonucu[] = [];
  wb.worksheets.forEach((ws, indeks) => {
    const satirlar: unknown[][] = [];
    ws.eachRow({ includeEmpty: true }, (r, no) => { if (no <= MAKS_SATIR + 20) satirlar[no - 1] = (r.values as unknown[]).slice(1); });
    if (satirlar.filter(Boolean).length < 2) return;
    const bs = baslikSatiriBul(satirlar.map((r) => r ?? []));
    const basliklar = (satirlar[bs] ?? []).map(hucreMetni);
    const veri = satirlar.slice(bs + 1).map((r, i) => ({ r: r ?? [], no: bs + i + 2 })).filter((x) => x.r.some((v) => hucreMetni(v) !== ""));
    const ornekMetin = veri.slice(0, 20).map((x) => x.r.map(hucreMetni).join(" ")).join(" ");
    const tahmin = turTahmin(ws.name, basliklar, ornekMetin).tur;
    const a = ayarlar[indeks] ?? {};
    const tur = (a.tur ?? tahmin ?? "atla") as Tur | "atla";
    const kolonlar = tur === "atla" ? basliklar.map(() => null) : (a.kolonlar && a.kolonlar.length ? basliklar.map((_, i) => a.kolonlar![i] ?? null) : eslestir(basliklar, tur));
    // Demir çap sütunlarında birim: değerler küçükse ton
    const capKolonlari = kolonlar.map((k, i) => (k?.startsWith("cap_") ? i : -1)).filter((i) => i >= 0);
    const capMaks = Math.max(0, ...veri.flatMap((x) => capKolonlari.map((i) => Number(sayiCoz(x.r[i]) ?? 0))));
    const capBirim = a.capBirim ?? (capKolonlari.length && capMaks > 0 && capMaks < 60 ? "ton" : "kg");
    const ayar: SayfaAyari = { tur, kolonlar, capBirim };
    const kayitlar = tur === "atla" ? [] : veri.slice(0, MAKS_SATIR).map((x) => satirCoz(tur, x.r, kolonlar, x.no, capBirim, varsayilanKdv));
    sonuc.push({ indeks, ad: ws.name, baslikSatiri: bs + 1, basliklar, ornekler: basliklar.map((_, i) => hucreMetni(veri[0]?.r[i])), tahmin, ayar, kayitlar });
  });
  return sonuc;
}

function satirCoz(tur: Tur, r: unknown[], kolonlar: (string | null)[], satirNo: number, capBirim: "kg" | "ton", varsayilanKdv: string): Kayit {
  const ham: Record<string, unknown> = {};
  kolonlar.forEach((k, i) => { if (k) ham[k] = r[i]; });
  const deger: Record<string, string> = {};
  const metin = (k: string) => hucreMetni(ham[k]);
  const sayi = (k: string) => sayiCoz(ham[k]);
  const hatalar: string[] = [];
  const tarih = tarihCoz(ham.tarih);
  if (!tarih) hatalar.push("tarih okunamadı");
  else if (tarih > new Date().toISOString().slice(0, 10)) hatalar.push("ileri tarih");
  deger.tarih = tarih ?? metin("tarih");
  for (const k of ["irsaliyeNo", "plaka", "tedarikci", "aciklama", "saat", "betonSinifi", "dokumMahalli", "malzeme"]) if (ham[k] !== undefined) deger[k] = metin(k);
  const kdv = sayi("kdvOrani");
  deger.kdvOrani = (kdv ? (kdv.lt(1) && kdv.gt(0) ? kdv.mul(100) : kdv) : d(varsayilanKdv)).toString(); // 0,20 → 20
  for (const z of ZORUNLU[tur]) if (z !== "tarih" && !metin(z)) hatalar.push(`${ALANLAR[tur][z].toLocaleLowerCase("tr-TR")} boş`);

  if (tur === "beton") {
    const m3 = sayi("miktarM3");
    if (!m3 || m3.lte(0)) hatalar.push("m³ yok"); else if (m3.gt(20)) hatalar.push("m³ bir mikser için çok büyük (>20)");
    deger.miktarM3 = m3?.toString() ?? "";
    deger.betonSinifi = (deger.betonSinifi ?? "").toUpperCase().replace(/\s/g, "");
    deger.birimFiyat = birimFiyat(sayi("birimFiyat"), sayi("tutar"), m3);
    if (!deger.dokumMahalli) deger.dokumMahalli = "Belirtilmemiş";
  }
  if (tur === "duvar") {
    const adet = sayi("adet"), palet = sayi("palet");
    if (!adet && !palet) hatalar.push("adet ve palet yok");
    deger.adet = adet?.toString() ?? ""; deger.palet = palet?.toString() ?? "";
    deger.birimFiyat = birimFiyat(sayi("birimFiyat"), sayi("tutar"), adet);
  }
  if (tur === "demir") {
    const kalemler: { cap: number; kg: string }[] = [];
    const carpan = (alan: string) => (alan === "ton" || capBirim === "ton" ? 1000 : 1);
    if (kolonlar.includes("cap")) {
      const cap = Number(String(metin("cap")).replace(/\D/g, ""));
      const kg = sayi("kg") ?? (sayi("ton") ? sayi("ton")!.mul(1000) : null);
      if (!(DEMIR_CAPLARI as readonly number[]).includes(cap)) hatalar.push(`çap tanınmadı ("${metin("cap")}")`);
      else if (!kg || kg.lte(0)) hatalar.push("miktar yok");
      else kalemler.push({ cap, kg: kg.toString() });
    } else {
      for (const c of DEMIR_CAPLARI) { const v = sayi(`cap_${c}`); if (v && v.gt(0)) kalemler.push({ cap: c, kg: v.mul(carpan(`cap_${c}`)).toString() }); }
      if (kalemler.length === 0) hatalar.push("hiçbir çapta miktar yok");
    }
    deger.kalemler = JSON.stringify(kalemler);
    const toplamKg = kalemler.reduce((t, k) => t.add(k.kg), new Decimal(0));
    deger.tonFiyati = birimFiyat(sayi("tonFiyati"), sayi("tutar"), toplamKg.gt(0) ? toplamKg.div(1000) : null);
  }
  return { satirNo, deger, hata: hatalar.length ? hatalar.join(", ") : null };
}

/** Birim fiyat yoksa tutar ÷ miktar */
function birimFiyat(bf: Decimal | null, tutar: Decimal | null, miktar: Decimal | null | undefined) {
  if (bf && bf.gt(0)) return bf.toString();
  if (tutar && miktar && miktar.gt(0)) return kurus(tutar.div(miktar)).toString();
  return "0";
}

// ---------------- Mükerrer kontrol ve yazma ----------------

export async function mukerrerIsaretle(projeId: string, sayfalar: SayfaSonucu[]) {
  const [beton, demir, duvar] = await Promise.all([
    prisma.betonGirisi.findMany({ where: { projeId, deletedAt: null }, select: { irsaliyeNo: true } }),
    prisma.demirGirisi.findMany({ where: { projeId, deletedAt: null }, select: { irsaliyeNo: true } }),
    prisma.duvarMalzemeGirisi.findMany({ where: { projeId, deletedAt: null, irsaliyeNo: { not: null } }, select: { irsaliyeNo: true } }),
  ]);
  const mevcut: Record<Tur, Set<string>> = { beton: new Set(beton.map((x) => x.irsaliyeNo)), demir: new Set(demir.map((x) => x.irsaliyeNo)), duvar: new Set(duvar.map((x) => x.irsaliyeNo!)) };
  for (const s of sayfalar) {
    if (s.ayar.tur === "atla") continue;
    const gorulen = new Set<string>();
    for (const k of s.kayitlar) {
      const irs = k.deger.irsaliyeNo?.trim();
      if (!irs) continue;
      // demir uzun formatta aynı irsaliyenin birden çok satırı (çap) normaldir → yalnız veritabanındakiyle karşılaştır
      if (mevcut[s.ayar.tur].has(irs) || (s.ayar.tur !== "demir" && gorulen.has(irs))) k.mukerrer = true;
      gorulen.add(irs);
    }
  }
}

async function cariBulVeyaOlustur(tx: Prisma.TransactionClient, unvan: string | undefined, onbellek: Map<string, string>) {
  const ad = unvan?.trim();
  if (!ad) return null;
  const anahtar = ad.toLocaleLowerCase("tr-TR");
  if (onbellek.has(anahtar)) return onbellek.get(anahtar)!;
  const varolan = await tx.cari.findFirst({ where: { deletedAt: null, unvan: { equals: ad, mode: "insensitive" } } })
    ?? await tx.cari.findFirst({ where: { deletedAt: null, unvan: { contains: ad, mode: "insensitive" } } });
  const id = varolan?.id ?? (await tx.cari.create({ data: { kod: `OTO-${Date.now().toString(36).toUpperCase()}-${onbellek.size}`, unvan: ad, tipler: ["TEDARIKCI"] } })).id;
  onbellek.set(anahtar, id);
  return id;
}

async function malzemeBulVeyaOlustur(tx: Prisma.TransactionClient, ad: string, paletIcerigi: Decimal | null, onbellek: Map<string, { id: string; paletIcerigi: Decimal | null }>) {
  const anahtar = ad.toLocaleLowerCase("tr-TR");
  if (onbellek.has(anahtar)) return onbellek.get(anahtar)!;
  const varolan = await tx.malzeme.findFirst({ where: { ad: { equals: ad, mode: "insensitive" } } });
  let m = varolan ? { id: varolan.id, paletIcerigi: varolan.paletIcerigi ? d(varolan.paletIcerigi) : null } : null;
  if (!m) {
    const grup = await tx.malzemeGrubu.upsert({ where: { ad: "Duvar Malzemeleri" }, create: { ad: "Duvar Malzemeleri" }, update: {} });
    const yeni = await tx.malzeme.create({ data: { kod: `DUV-OTO-${Date.now().toString(36).toUpperCase()}-${onbellek.size}`, ad, grupId: grup.id, birim: "ADET", paletIcerigi } });
    m = { id: yeni.id, paletIcerigi };
  }
  onbellek.set(anahtar, m);
  return m;
}

export interface UygulamaOzeti { tur: Tur; eklenen: number; mukerrer: number; hatali: number }

/** Geçerli ve mükerrer olmayan kayıtları yazar; maliyet defterine ekler */
export async function uygula(projeId: string, sayfalar: SayfaSonucu[], userId: string): Promise<UygulamaOzeti[]> {
  const ozet: UygulamaOzeti[] = [];
  const cariOnb = new Map<string, string>(), malzOnb = new Map<string, { id: string; paletIcerigi: Decimal | null }>();
  for (const s of sayfalar) {
    if (s.ayar.tur === "atla") continue;
    const tur = s.ayar.tur;
    const gecerli = s.kayitlar.filter((k) => !k.hata && !k.mukerrer);
    const o: UygulamaOzeti = { tur, eklenen: 0, mukerrer: s.kayitlar.filter((k) => k.mukerrer).length, hatali: s.kayitlar.filter((k) => k.hata && !k.mukerrer).length };
    // demir: aynı (tarih, irsaliye) satırları tek girişte birleşir
    const demirGruplari = new Map<string, Kayit[]>();
    if (tur === "demir") for (const k of gecerli) { const a = `${k.deger.tarih}|${k.deger.irsaliyeNo}`; demirGruplari.set(a, [...(demirGruplari.get(a) ?? []), k]); }
    await prisma.$transaction(async (tx) => {
      if (tur === "beton") for (const k of gecerli) {
        const v = k.deger, tarih = new Date(`${v.tarih}T00:00:00Z`);
        const h = betonHesapla(v.miktarM3, v.birimFiyat, v.kdvOrani);
        const g = await tx.betonGirisi.create({ data: { projeId, tarih, saat: v.saat || null, tedarikciId: await cariBulVeyaOlustur(tx, v.tedarikci, cariOnb), irsaliyeNo: v.irsaliyeNo, plaka: v.plaka?.toUpperCase() || null, betonSinifi: v.betonSinifi, miktarM3: v.miktarM3, dokumMahalli: v.dokumMahalli, birimFiyat: v.birimFiyat, kdvOrani: v.kdvOrani, ...h, aciklama: [v.aciklama, "Excel'den aktarıldı"].filter(Boolean).join(" · "), olusturanId: userId } });
        await maliyetYaz(tx, { projeId, kaynakTipi: "BETON", kaynakId: g.id, bilesen: "MALZEME", tarih, tutar: h.tutar, aciklama: `Beton ${g.betonSinifi} · irs. ${g.irsaliyeNo} (Excel)` });
        o.eklenen++;
      }
      if (tur === "demir") for (const grup of demirGruplari.values()) {
        const v = grup[0].deger, tarih = new Date(`${v.tarih}T00:00:00Z`);
        const kalemMap = new Map<number, Decimal>();
        for (const k of grup) for (const x of JSON.parse(k.deger.kalemler) as { cap: number; kg: string }[]) kalemMap.set(x.cap, (kalemMap.get(x.cap) ?? d(0)).add(x.kg));
        const tonFiyati = grup.map((k) => k.deger.tonFiyati).find((x) => Number(x) > 0) ?? "0";
        const h = demirHesapla([...kalemMap].map(([cap, kg]) => ({ cap, kg })), tonFiyati, v.kdvOrani);
        const g = await tx.demirGirisi.create({ data: { projeId, tarih, tedarikciId: await cariBulVeyaOlustur(tx, v.tedarikci, cariOnb), irsaliyeNo: v.irsaliyeNo, plaka: v.plaka?.toUpperCase() || null, birimFiyat: tonFiyati, kdvOrani: v.kdvOrani, toplamKg: h.toplamKg, tutar: h.tutar, kdvTutari: h.kdvTutari, toplamTutar: h.toplamTutar, aciklama: "Excel'den aktarıldı", olusturanId: userId, kalemler: { create: h.satirlar.map((x) => ({ cap: x.cap, miktarKg: x.kg, birimFiyat: x.tonFiyati, tutar: x.tutar })) } } });
        await maliyetYaz(tx, { projeId, kaynakTipi: "DEMIR", kaynakId: g.id, bilesen: "MALZEME", tarih, tutar: h.tutar, aciklama: `Demir irs. ${g.irsaliyeNo} (Excel)` });
        o.eklenen++;
      }
      if (tur === "duvar") for (const k of gecerli) {
        const v = k.deger, tarih = new Date(`${v.tarih}T00:00:00Z`);
        const icerik = v.adet && v.palet && Number(v.palet) > 0 ? d(v.adet).div(v.palet).toDecimalPlaces(0) : null;
        const m = await malzemeBulVeyaOlustur(tx, v.malzeme, icerik, malzOnb);
        if (!v.adet && !m.paletIcerigi) { o.hatali++; continue; }
        const h = duvarHesapla({ paletAdedi: v.palet || undefined, adet: v.adet || undefined, paletIcerigi: m.paletIcerigi, birim: "ADET", birimFiyat: v.birimFiyat, kdvOrani: v.kdvOrani });
        const g = await tx.duvarMalzemeGirisi.create({ data: { projeId, tarih, tedarikciId: await cariBulVeyaOlustur(tx, v.tedarikci, cariOnb), malzemeId: m.id, irsaliyeNo: v.irsaliyeNo || null, plaka: v.plaka?.toUpperCase() || null, paletAdedi: v.palet || null, adet: h.adet, birim: "ADET", birimFiyat: v.birimFiyat, kdvOrani: v.kdvOrani, tutar: h.tutar, kdvTutari: h.kdvTutari, toplamTutar: h.toplamTutar, aciklama: "Excel'den aktarıldı", olusturanId: userId } });
        await maliyetYaz(tx, { projeId, kaynakTipi: "DUVAR_MALZEMESI", kaynakId: g.id, bilesen: "MALZEME", tarih, tutar: h.tutar, aciklama: `${v.malzeme} (Excel)` });
        o.eklenen++;
      }
    }, { timeout: 120_000 });
    ozet.push(o);
  }
  return ozet;
}

/** Sayfa ayarlarını form / URL parametrelerinden oku: tur_0, k_0_3, capBirim_0 */
export function ayarlariOku(get: (k: string) => string | null | undefined, sayfaSayisi = 30, kolonSayisi = 60): Ayarlar {
  const a: Ayarlar = {};
  for (let i = 0; i < sayfaSayisi; i++) {
    const tur = get(`tur_${i}`);
    if (!tur) continue;
    const kolonlar: (string | null)[] = [];
    let var_ = false;
    for (let j = 0; j < kolonSayisi; j++) { const v = get(`k_${i}_${j}`); if (v !== null && v !== undefined) var_ = true; kolonlar.push(v ? v : null); }
    const cb = get(`capBirim_${i}`);
    // Tür değiştirildiyse eski türün sütun eşlemesi geçersiz → yeni tür için otomatik eşleme
    const turDegisti = get(`onceki_${i}`) !== null && get(`onceki_${i}`) !== undefined && get(`onceki_${i}`) !== tur;
    a[i] = { tur: tur as Tur | "atla", ...(var_ && !turDegisti ? { kolonlar } : {}), ...(cb === "kg" || cb === "ton" ? { capBirim: cb } : {}) };
  }
  return a;
}
