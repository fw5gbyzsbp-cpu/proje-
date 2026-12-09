"use server";
import { demirGirisiStoga, duvarGirisiStoga, kaynakStokSil } from "@/modules/stok/service";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { normalizeSayi } from "@/lib/para";
import { metin, onayKutusu, opsMetin, opsSayi, opsUuid, sayi, tarih as tarihSema, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { maliyetSil, maliyetYaz, sahaTarihKontrol } from "@/modules/saha/service";
import { betonHesapla, demirHesapla, DEMIR_CAPLARI, duvarHesapla } from "./hesap";

const kdv = sayi({ min: 0, max: 100 });

// ---------------- Beton ----------------

export async function betonEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const projeId = uuid.parse(o.projeId);
    const u = await islemYetkisi("saha:giris", { projeId });
    const v = z.object({
      tarih: tarihSema, saat: opsMetin, tedarikciId: opsUuid, irsaliyeNo: metin("İrsaliye no"), plaka: opsMetin,
      betonSinifi: metin("Beton sınıfı"), katki: opsMetin, miktarM3: sayi({ min: 0.1, max: 20 }), dokumMahalli: metin("Döküm mahalli"),
      kesifKalemiId: opsUuid, pompaKullanildi: onayKutusu, numuneAlindi: onayKutusu, birimFiyat: sayi({ min: 0 }), kdvOrani: kdv, aciklama: opsMetin,
    }).parse(o);
    const tarih = tarihDate(v.tarih);
    await sahaTarihKontrol(u, projeId, tarih);
    const h = betonHesapla(v.miktarM3, v.birimFiyat, v.kdvOrani);
    const kayit = await prisma.$transaction(async (tx) => {
      const k = await tx.betonGirisi.create({
        data: {
          projeId, tarih, saat: v.saat ?? null, tedarikciId: v.tedarikciId ?? null, irsaliyeNo: v.irsaliyeNo, plaka: v.plaka?.toUpperCase() ?? null,
          betonSinifi: v.betonSinifi.toUpperCase(), katki: v.katki ?? null, miktarM3: v.miktarM3, dokumMahalli: v.dokumMahalli, kesifKalemiId: v.kesifKalemiId ?? null,
          pompaKullanildi: v.pompaKullanildi, numuneAlindi: v.numuneAlindi, birimFiyat: v.birimFiyat, kdvOrani: v.kdvOrani, ...h, aciklama: v.aciklama ?? null, olusturanId: u.id,
        },
      });
      await maliyetYaz(tx, { projeId, kaynakTipi: "BETON", kaynakId: k.id, bilesen: "MALZEME", tarih, tutar: h.tutar, kesifKalemiId: k.kesifKalemiId, aciklama: `Beton ${k.betonSinifi} ${v.miktarM3} m³ · irs. ${k.irsaliyeNo}` });
      await auditLog({ userId: u.id, varlik: "BetonGirisi", varlikId: k.id, islem: "CREATE", sonraki: k }, tx);
      return k;
    });
    revalidatePath(`/projeler/${projeId}/beton`);
    return `Mikser kaydedildi: ${kayit.betonSinifi} · ${v.miktarM3.replace(".", ",")} m³ · irsaliye ${kayit.irsaliyeNo}`;
  });
}

export async function betonSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const k = await prisma.betonGirisi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) } });
    const u = await islemYetkisi("saha:giris", { projeId: k.projeId });
    await sahaTarihKontrol(u, k.projeId, k.tarih);
    await prisma.$transaction(async (tx) => {
      await tx.betonGirisi.update({ where: { id: k.id }, data: { deletedAt: new Date(), version: { increment: 1 } } });
      await maliyetSil(tx, "BETON", k.id);
    });
    await auditLog({ userId: u.id, varlik: "BetonGirisi", varlikId: k.id, islem: "DELETE", onceki: k });
    revalidatePath(`/projeler/${k.projeId}/beton`);
    return "Mikser kaydı silindi.";
  });
}

// ---------------- Demir ----------------

export async function demirEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const projeId = uuid.parse(o.projeId);
    const u = await islemYetkisi("saha:giris", { projeId });
    const v = z.object({
      tarih: tarihSema, tedarikciId: opsUuid, irsaliyeNo: metin("İrsaliye no"), plaka: opsMetin, tonFiyati: sayi({ min: 0 }), kdvOrani: kdv, aciklama: opsMetin,
    }).parse(o);
    const kalemler = DEMIR_CAPLARI.map((cap) => ({ cap, kg: normalizeSayi(o[`kg_${cap}`] ?? "0") }));
    if (kalemler.some((k) => !/^\d+(\.\d+)?$/.test(k.kg))) throw new IslemHatasi("Kg değerleri sayı olmalı.");
    const h = demirHesapla(kalemler, v.tonFiyati, v.kdvOrani);
    if (h.satirlar.length === 0) throw new IslemHatasi("En az bir çap için kg girin.");
    const tarih = tarihDate(v.tarih);
    await sahaTarihKontrol(u, projeId, tarih);
    const kayit = await prisma.$transaction(async (tx) => {
      const k = await tx.demirGirisi.create({
        data: {
          projeId, tarih, tedarikciId: v.tedarikciId ?? null, irsaliyeNo: v.irsaliyeNo, plaka: v.plaka?.toUpperCase() ?? null, birimFiyat: v.tonFiyati,
          kdvOrani: v.kdvOrani, toplamKg: h.toplamKg, tutar: h.tutar, kdvTutari: h.kdvTutari, toplamTutar: h.toplamTutar, aciklama: v.aciklama ?? null, olusturanId: u.id,
          kalemler: { create: h.satirlar.map((s) => ({ cap: s.cap, miktarKg: s.kg, birimFiyat: s.tonFiyati, tutar: s.tutar })) },
        },
      });
      await demirGirisiStoga(tx, k.id);
      await maliyetYaz(tx, { projeId, kaynakTipi: "DEMIR", kaynakId: k.id, bilesen: "MALZEME", tarih, tutar: h.tutar, aciklama: `Demir ${h.toplamKg.toFixed(0)} kg · irs. ${k.irsaliyeNo}` });
      await auditLog({ userId: u.id, varlik: "DemirGirisi", varlikId: k.id, islem: "CREATE", sonraki: { ...k, kalemler: h.satirlar } }, tx);
      return k;
    });
    revalidatePath(`/projeler/${projeId}/demir`);
    return `Demir girişi kaydedildi: ${(h.toplamKg.toNumber() / 1000).toLocaleString("tr-TR", { maximumFractionDigits: 3 })} ton · irsaliye ${kayit.irsaliyeNo}`;
  });
}

export async function demirSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const k = await prisma.demirGirisi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) } });
    const u = await islemYetkisi("saha:giris", { projeId: k.projeId });
    await sahaTarihKontrol(u, k.projeId, k.tarih);
    await prisma.$transaction(async (tx) => {
      await kaynakStokSil(tx, "DEMIR_GIRISI", k.id);
      await tx.demirGirisi.update({ where: { id: k.id }, data: { deletedAt: new Date(), version: { increment: 1 } } });
      await maliyetSil(tx, "DEMIR", k.id);
    });
    await auditLog({ userId: u.id, varlik: "DemirGirisi", varlikId: k.id, islem: "DELETE", onceki: k });
    revalidatePath(`/projeler/${k.projeId}/demir`);
    return "Demir girişi silindi.";
  });
}

// ---------------- Bims / tuğla / gazbeton ----------------

export async function duvarEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const projeId = uuid.parse(o.projeId);
    const u = await islemYetkisi("saha:giris", { projeId });
    const v = z.object({
      tarih: tarihSema, tedarikciId: opsUuid, malzemeId: uuid, irsaliyeNo: opsMetin, plaka: opsMetin, paletAdedi: opsSayi({ min: 0 }),
      adet: opsSayi({ min: 0 }), birim: z.enum(["ADET", "PALET"]), birimFiyat: sayi({ min: 0 }), kdvOrani: kdv, aciklama: opsMetin,
    }).parse(o);
    const malzeme = await prisma.malzeme.findUniqueOrThrow({ where: { id: v.malzemeId } });
    if (!v.adet && !v.paletAdedi) throw new IslemHatasi("Palet veya adet girin.");
    if (!v.adet && !malzeme.paletIcerigi) throw new IslemHatasi(`${malzeme.ad} için palet içeriği tanımlı değil; adedi girin.`);
    if (v.birim === "PALET" && !v.paletAdedi) throw new IslemHatasi("Palet fiyatıyla girişte palet adedi zorunlu.");
    const h = duvarHesapla({ paletAdedi: v.paletAdedi, adet: v.adet, paletIcerigi: malzeme.paletIcerigi, birim: v.birim, birimFiyat: v.birimFiyat, kdvOrani: v.kdvOrani });
    const tarih = tarihDate(v.tarih);
    await sahaTarihKontrol(u, projeId, tarih);
    await prisma.$transaction(async (tx) => {
      const k = await tx.duvarMalzemeGirisi.create({
        data: {
          projeId, tarih, tedarikciId: v.tedarikciId ?? null, malzemeId: malzeme.id, irsaliyeNo: v.irsaliyeNo ?? null, plaka: v.plaka?.toUpperCase() ?? null,
          paletAdedi: v.paletAdedi ?? null, adet: h.adet, birim: v.birim, birimFiyat: v.birimFiyat, kdvOrani: v.kdvOrani,
          tutar: h.tutar, kdvTutari: h.kdvTutari, toplamTutar: h.toplamTutar, aciklama: v.aciklama ?? null, olusturanId: u.id,
        },
      });
      await duvarGirisiStoga(tx, k.id);
      await maliyetYaz(tx, { projeId, kaynakTipi: "DUVAR_MALZEMESI", kaynakId: k.id, bilesen: "MALZEME", tarih, tutar: h.tutar, aciklama: `${malzeme.ad} ${h.adet.toFixed(0)} adet` });
      await auditLog({ userId: u.id, varlik: "DuvarMalzemeGirisi", varlikId: k.id, islem: "CREATE", sonraki: k }, tx);
    });
    revalidatePath(`/projeler/${projeId}/duvar`);
    return `${malzeme.ad}: ${h.adet.toNumber().toLocaleString("tr-TR")} adet kaydedildi.`;
  });
}

export async function duvarSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const k = await prisma.duvarMalzemeGirisi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) } });
    const u = await islemYetkisi("saha:giris", { projeId: k.projeId });
    await sahaTarihKontrol(u, k.projeId, k.tarih);
    await prisma.$transaction(async (tx) => {
      await kaynakStokSil(tx, "DUVAR_GIRISI", k.id);
      await tx.duvarMalzemeGirisi.update({ where: { id: k.id }, data: { deletedAt: new Date(), version: { increment: 1 } } });
      await maliyetSil(tx, "DUVAR_MALZEMESI", k.id);
    });
    await auditLog({ userId: u.id, varlik: "DuvarMalzemeGirisi", varlikId: k.id, islem: "DELETE", onceki: k });
    revalidatePath(`/projeler/${k.projeId}/duvar`);
    return "Giriş silindi.";
  });
}

/** Sahadan hızlı malzeme kartı (ör. yeni bims tipi) */
export async function duvarMalzemesiEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("saha:giris");
    const v = z.object({ ad: metin("Malzeme adı"), paletIcerigi: opsSayi({ min: 1 }), m2BasinaAdet: opsSayi({ min: 0 }) }).parse(formNesnesi(fd));
    const grup = await prisma.malzemeGrubu.upsert({ where: { ad: "Duvar Malzemeleri" }, create: { ad: "Duvar Malzemeleri" }, update: {} });
    const sayac = await prisma.malzeme.count({ where: { grupId: grup.id } });
    const m = await prisma.malzeme.create({
      data: { kod: `DUV-${String(sayac + 1).padStart(3, "0")}-${Date.now().toString(36).slice(-3).toUpperCase()}`, ad: v.ad, grupId: grup.id, birim: "ADET", paletIcerigi: v.paletIcerigi ?? null, m2BasinaAdet: v.m2BasinaAdet ?? null },
    });
    await auditLog({ userId: u.id, varlik: "Malzeme", varlikId: m.id, islem: "CREATE", sonraki: m });
    revalidatePath("/projeler", "layout");
    return `"${m.ad}" eklendi.`;
  });
}
