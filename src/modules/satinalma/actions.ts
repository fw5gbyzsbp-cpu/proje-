"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Birim, TalepTipi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { d, kurus, normalizeSayi } from "@/lib/para";
import { onayKutusu, opsMetin, opsSayi, opsTarih, sayi, tarih as tarihSema, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { mevcutKullanici } from "@/modules/auth/oturum";
import { kararVer, onayBaslat } from "@/modules/onay/service";
import { maliyetYaz } from "@/modules/saha/service";
import { sozlesmeOnayKarari } from "@/modules/sozlesme/service";
import { teklifKiyasla } from "./hesap";
import { belgeNo, projeDeposu, TALEP_BILESEN } from "./service";

const yol = (talepId: string) => `/satinalma/${talepId}`;

// ---------------- Talep ----------------

export async function talepOlustur(_: EylemSonucu, fd: FormData) {
  let hedef: string | null = null;
  const r = await eylem(async () => {
    const o = formNesnesi(fd);
    const projeId = uuid.parse(o.projeId);
    const u = await islemYetkisi("satinalma:talep", { projeId });
    const v = z.object({ tip: z.nativeEnum(TalepTipi), ihtiyacTarihi: opsTarih, aciliyet: z.enum(["1", "2", "3"]).default("2"), aciklama: opsMetin }).parse(o);
    const tanimlar = fd.getAll("k_tanim").map(String), birimler = fd.getAll("k_birim").map(String), miktarlar = fd.getAll("k_miktar").map(String), notlar = fd.getAll("k_aciklama").map(String);
    const kalemler = tanimlar
      .map((t, i) => ({ tanim: t.trim(), birim: birimler[i], miktar: normalizeSayi(miktarlar[i] ?? ""), aciklama: notlar[i]?.trim() || null }))
      .filter((k) => k.tanim);
    if (kalemler.length === 0) throw new IslemHatasi("En az bir kalem girin.");
    for (const k of kalemler) {
      if (!(k.birim in Birim)) throw new IslemHatasi(`"${k.tanim}" için birim seçin.`);
      if (!(Number(k.miktar) > 0)) throw new IslemHatasi(`"${k.tanim}" için miktar girin.`);
    }
    const malzemeler = await prisma.malzeme.findMany({ where: { ad: { in: kalemler.map((k) => k.tanim) } }, select: { id: true, ad: true } });
    const onaya = o.islem !== "taslak";
    const sonuc = await prisma.$transaction(async (tx) => {
      const no = await belgeNo(tx, "ST");
      const t = await tx.satinAlmaTalebi.create({
        data: {
          no, projeId, tip: v.tip, talepTarihi: tarihDate(new Date().toISOString().slice(0, 10)), ihtiyacTarihi: v.ihtiyacTarihi ? tarihDate(v.ihtiyacTarihi) : null,
          aciliyet: Number(v.aciliyet), aciklama: v.aciklama ?? null, talepEdenId: u.id, durum: "TASLAK",
          kalemler: { create: kalemler.map((k, i) => ({ siraNo: i + 1, tanim: k.tanim, birim: k.birim as Birim, miktar: k.miktar, aciklama: k.aciklama, malzemeId: malzemeler.find((m) => m.ad === k.tanim)?.id ?? null })) },
        },
      });
      let mesaj = `${no} taslak olarak kaydedildi.`;
      if (onaya) mesaj = await talepOnayaGonderTx(tx, t.id, u.id);
      await auditLog({ userId: u.id, varlik: "SatinAlmaTalebi", varlikId: t.id, islem: "CREATE", sonraki: { no, kalemler } }, tx);
      return { id: t.id, mesaj };
    });
    hedef = yol(sonuc.id);
    return sonuc.mesaj;
  });
  if (hedef) redirect(hedef);
  return r;
}

async function talepOnayaGonderTx(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], talepId: string, userId: string) {
  const t = await tx.satinAlmaTalebi.findUniqueOrThrow({ where: { id: talepId }, include: { kalemler: true } });
  const ozet = `${t.no} · ${t.kalemler.slice(0, 2).map((k) => k.tanim).join(", ")}${t.kalemler.length > 2 ? ` +${t.kalemler.length - 2}` : ""}`;
  const b = await onayBaslat(tx, { belgeTipi: "SATIN_ALMA_TALEBI", belgeId: t.id, projeId: t.projeId, tutar: 0, ozet, baslatanId: userId });
  if (b.durum === "OTOMATIK") {
    await tx.satinAlmaTalebi.update({ where: { id: t.id }, data: { durum: "ONAYLANDI" } });
    return `${t.no} oluşturuldu; onay kuralı olmadığı için doğrudan onaylandı.`;
  }
  await tx.satinAlmaTalebi.update({ where: { id: t.id }, data: { durum: "ONAYDA" } });
  return `${t.no} onaya gönderildi (${b.ilkAdim.role?.ad ?? b.ilkAdim.user?.adSoyad}).`;
}

export async function talepOnayaGonder(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const t = await prisma.satinAlmaTalebi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("talepId")) } });
    const u = await islemYetkisi("satinalma:talep", { projeId: t.projeId });
    if (!["TASLAK", "REDDEDILDI"].includes(t.durum)) throw new IslemHatasi("Talep zaten onay sürecinde.");
    const mesaj = await prisma.$transaction((tx) => talepOnayaGonderTx(tx, t.id, u.id));
    revalidatePath(yol(t.id));
    return mesaj;
  });
}

export async function talepIptal(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const t = await prisma.satinAlmaTalebi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("talepId")) } });
    const u = await islemYetkisi("satinalma:talep", { projeId: t.projeId });
    if (t.durum === "SIPARISE_DONUSTU") throw new IslemHatasi("Siparişe dönüşmüş talep iptal edilemez; siparişi iptal edin.");
    await prisma.$transaction([
      prisma.satinAlmaTalebi.update({ where: { id: t.id }, data: { durum: "IPTAL" } }),
      prisma.onayTalebi.updateMany({ where: { belgeId: t.id, durum: "ONAYDA" }, data: { durum: "IPTAL", tamamlanma: new Date() } }),
    ]);
    await auditLog({ userId: u.id, varlik: "SatinAlmaTalebi", varlikId: t.id, islem: "IPTAL" });
    revalidatePath(yol(t.id));
    return `${t.no} iptal edildi.`;
  });
}

// ---------------- Onay kararı (talep ve sipariş) ----------------

export async function onayKarari(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await mevcutKullanici();
    if (!u) throw new IslemHatasi("Oturumunuz sona erdi.", "OTURUM");
    await islemYetkisi("proje:goruntule");
    const onayTalebiId = uuid.parse(fd.get("onayTalebiId"));
    const karar = z.enum(["ONAYLANDI", "REDDEDILDI"]).parse(fd.get("karar"));
    const aciklama = fd.get("aciklama")?.toString().trim() || null;
    let ekYol: string | null = null;
    const { mesaj, talepId } = await prisma.$transaction(async (tx) => {
      const r = await kararVer(tx, u, onayTalebiId, karar, aciklama);
      const t = r.onayTalebi;
      if (t.belgeTipi === "SATIN_ALMA_TALEBI") {
        if (r.sonuc === "ONAYLANDI") await tx.satinAlmaTalebi.update({ where: { id: t.belgeId }, data: { durum: "ONAYLANDI" } });
        if (r.sonuc === "REDDEDILDI") await tx.satinAlmaTalebi.update({ where: { id: t.belgeId }, data: { durum: "REDDEDILDI" } });
        return { talepId: t.belgeId, mesaj: r.sonuc === "ONAYLANDI" ? "Talep onaylandı; teklif toplanabilir." : r.sonuc === "REDDEDILDI" ? "Talep reddedildi." : `Onaylandı; sıradaki onay: ${r.sonrakiAdim?.role?.ad ?? "sonraki kişi"}.` };
      }
      if (t.belgeTipi === "SIPARIS") {
        const s = await tx.siparis.findUniqueOrThrow({ where: { id: t.belgeId } });
        if (r.sonuc === "ONAYLANDI") await tx.siparis.update({ where: { id: s.id }, data: { durum: "ONAYLANDI" } });
        if (r.sonuc === "REDDEDILDI") {
          await tx.siparis.update({ where: { id: s.id }, data: { durum: "IPTAL" } });
          if (s.teklifId) await tx.teklif.update({ where: { id: s.teklifId }, data: { secildi: false } });
          if (s.talepId) await tx.satinAlmaTalebi.update({ where: { id: s.talepId }, data: { durum: "TEKLIF_TOPLANIYOR" } });
        }
        return { talepId: s.talepId, mesaj: r.sonuc === "ONAYLANDI" ? `${s.no} onaylandı; tedarikçiye iletilebilir.` : r.sonuc === "REDDEDILDI" ? `${s.no} reddedildi; başka bir teklif seçilebilir.` : `Onaylandı; sıradaki onay: ${r.sonrakiAdim?.role?.ad ?? "sonraki kişi"}.` };
      }
      if (t.belgeTipi === "SOZLESME" || t.belgeTipi === "HAKEDIS") {
        const x = await sozlesmeOnayKarari(tx, t.belgeTipi, t.belgeId, r.sonuc);
        ekYol = x.yol;
        return { talepId: null, mesaj: x.mesaj ?? `Onaylandı; sıradaki onay: ${r.sonrakiAdim?.role?.ad ?? "sonraki kişi"}.` };
      }
      return { talepId: null, mesaj: "Karar kaydedildi." };
    });
    await auditLog({ userId: u.id, varlik: "OnayTalebi", varlikId: onayTalebiId, islem: karar, sonraki: { aciklama } });
    if (talepId) revalidatePath(yol(talepId));
    if (ekYol) revalidatePath(ekYol);
    revalidatePath("/onaylarim");
    revalidatePath("/satinalma");
    return mesaj;
  });
}

// ---------------- Teklif ----------------

export async function teklifEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const talep = await prisma.satinAlmaTalebi.findUniqueOrThrow({ where: { id: uuid.parse(o.talepId) }, include: { kalemler: { orderBy: { siraNo: "asc" } } } });
    const u = await islemYetkisi("satinalma:yonet", { projeId: talep.projeId });
    if (!["ONAYLANDI", "TEKLIF_TOPLANIYOR"].includes(talep.durum)) throw new IslemHatasi("Teklif yalnızca onaylı talebe girilebilir.");
    const v = z.object({
      tedarikciId: uuid, teklifNo: opsMetin, teklifTarihi: tarihSema, gecerlilik: opsTarih,
      vadeGun: opsSayi({ min: 0, max: 720 }), teslimGun: opsSayi({ min: 0, max: 720 }), nakliyeDahil: onayKutusu, kdvOrani: sayi({ min: 0, max: 100 }), aciklama: opsMetin,
    }).parse(o);
    const kalemler = talep.kalemler.map((k) => ({ k, fiyat: o[`fiyat_${k.id}`] ? normalizeSayi(o[`fiyat_${k.id}`]!) : null }))
      .filter((x) => x.fiyat !== null && Number(x.fiyat) > 0);
    if (kalemler.some((x) => !/^\d+(\.\d+)?$/.test(x.fiyat!))) throw new IslemHatasi("Birim fiyatlar sayı olmalı.");
    if (kalemler.length === 0) throw new IslemHatasi("En az bir kalem için birim fiyat girin.");
    let tutar = d(0), kdv = d(0);
    for (const x of kalemler) { const t = kurus(d(x.k.miktar).mul(d(x.fiyat!))); tutar = tutar.add(t); kdv = kdv.add(kurus(t.mul(d(v.kdvOrani)).div(100))); }
    const tedarikci = await prisma.cari.findUniqueOrThrow({ where: { id: v.tedarikciId } });
    await prisma.$transaction(async (tx) => {
      const eski = await tx.teklif.findFirst({ where: { talepId: talep.id, tedarikciId: v.tedarikciId } });
      if (eski?.secildi) throw new IslemHatasi("Seçilmiş teklif değiştirilemez.");
      if (eski) await tx.teklif.delete({ where: { id: eski.id } });
      await tx.teklif.create({
        data: {
          talepId: talep.id, tedarikciId: v.tedarikciId, teklifNo: v.teklifNo ?? null, teklifTarihi: tarihDate(v.teklifTarihi), gecerlilik: v.gecerlilik ? tarihDate(v.gecerlilik) : null,
          vadeGun: Number(v.vadeGun ?? 0), teslimGun: v.teslimGun ? Number(v.teslimGun) : null, nakliyeDahil: v.nakliyeDahil, aciklama: v.aciklama ?? null,
          tutar, kdvTutari: kdv, toplamTutar: tutar.add(kdv),
          kalemler: { create: kalemler.map((x) => ({ talepKalemiId: x.k.id, malzemeId: x.k.malzemeId, miktar: x.k.miktar, birimFiyat: x.fiyat!, kdvOrani: v.kdvOrani, tutar: kurus(d(x.k.miktar).mul(d(x.fiyat!))) })) },
        },
      });
      await tx.satinAlmaTalebi.update({ where: { id: talep.id }, data: { durum: "TEKLIF_TOPLANIYOR" } });
      await auditLog({ userId: u.id, varlik: "Teklif", varlikId: talep.id, islem: eski ? "UPDATE" : "CREATE", sonraki: { tedarikci: tedarikci.unvan, tutar } }, tx);
    });
    revalidatePath(yol(talep.id));
    return `${tedarikci.unvan} teklifi kaydedildi${kalemler.length < talep.kalemler.length ? ` (${talep.kalemler.length - kalemler.length} kalem fiyatsız)` : ""}.`;
  });
}

export async function teklifSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const t = await prisma.teklif.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) }, include: { talep: true } });
    const u = await islemYetkisi("satinalma:yonet", { projeId: t.talep.projeId });
    if (t.secildi) throw new IslemHatasi("Seçilmiş teklif silinemez.");
    await prisma.teklif.delete({ where: { id: t.id } });
    await auditLog({ userId: u.id, varlik: "Teklif", varlikId: t.id, islem: "DELETE", onceki: t });
    revalidatePath(yol(t.talepId));
    return "Teklif silindi.";
  });
}

/** Teklifi seç → sipariş oluştur → sipariş onayına gönder (tutar limitine göre) */
export async function teklifSec(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const teklif = await prisma.teklif.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("teklifId")) }, include: { tedarikci: true, kalemler: { include: { talepKalemi: true } }, talep: { include: { kalemler: { orderBy: { siraNo: "asc" } }, teklifler: { include: { kalemler: true } } } } } });
    const talep = teklif.talep;
    const u = await islemYetkisi("satinalma:yonet", { projeId: talep.projeId });
    if (talep.durum !== "TEKLIF_TOPLANIYOR") throw new IslemHatasi("Bu talep için teklif seçilemez (durum uygun değil).");
    const gerekce = fd.get("gerekce")?.toString().trim() || null;
    const kiyas = teklifKiyasla(talep.kalemler, talep.teklifler.map((t) => ({ id: t.id, vadeGun: t.vadeGun, teslimGun: t.teslimGun, kalemler: t.kalemler })));
    if (kiyas.enUcuzTeklif && kiyas.enUcuzTeklif !== teklif.id && !gerekce)
      throw new IslemHatasi("Seçtiğiniz teklif en ucuz teklif değil. Seçim gerekçesini yazın (ör. teslim süresi, vade, kalite).");
    const mesaj = await prisma.$transaction(async (tx) => {
      const no = await belgeNo(tx, "SP");
      const s = await tx.siparis.create({
        data: {
          no, projeId: talep.projeId, tedarikciId: teklif.tedarikciId, talepId: talep.id, teklifId: teklif.id, siparisTarihi: tarihDate(new Date().toISOString().slice(0, 10)),
          teslimTarihi: teklif.teslimGun ? new Date(Date.now() + teklif.teslimGun * 86_400_000) : talep.ihtiyacTarihi, vadeGun: teklif.vadeGun,
          tutar: teklif.tutar, kdvTutari: teklif.kdvTutari, toplamTutar: teklif.toplamTutar, durum: "ONAYDA",
          aciklama: gerekce ? `Seçim gerekçesi: ${gerekce}` : null,
          kalemler: { create: [...teklif.kalemler].sort((x, y) => x.talepKalemi.siraNo - y.talepKalemi.siraNo).map((k, i) => ({ siraNo: i + 1, malzemeId: k.malzemeId, tanim: k.talepKalemi.tanim, birim: k.talepKalemi.birim, miktar: k.miktar, birimFiyat: k.birimFiyat, kdvOrani: k.kdvOrani, tutar: k.tutar, kesifKalemiId: k.talepKalemi.kesifKalemiId })) },
        },
      });
      await tx.teklif.update({ where: { id: teklif.id }, data: { secildi: true } });
      await tx.satinAlmaTalebi.update({ where: { id: talep.id }, data: { durum: "SIPARISE_DONUSTU" } });
      const b = await onayBaslat(tx, { belgeTipi: "SIPARIS", belgeId: s.id, projeId: talep.projeId, tutar: teklif.tutar, ozet: `${no} · ${teklif.tedarikci.unvan} · ${talep.no}`, baslatanId: u.id });
      if (b.durum === "OTOMATIK") { await tx.siparis.update({ where: { id: s.id }, data: { durum: "ONAYLANDI" } }); return `${no} oluşturuldu ve onaylandı (onay kuralı yok).`; }
      return `${no} oluşturuldu; ${b.ilkAdim.role?.ad ?? b.ilkAdim.user?.adSoyad} onayına gönderildi.`;
    });
    await auditLog({ userId: u.id, varlik: "Siparis", varlikId: talep.id, islem: "TEKLIF_SEC", sonraki: { teklif: teklif.id, gerekce } });
    revalidatePath(yol(talep.id));
    return mesaj;
  });
}

// ---------------- Teslim (mal / hizmet kabul) ----------------

export async function teslimAl(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const s = await prisma.siparis.findUniqueOrThrow({ where: { id: uuid.parse(o.siparisId) }, include: { kalemler: { orderBy: { siraNo: "asc" } }, talep: true } });
    const u = await islemYetkisi("satinalma:talep", { projeId: s.projeId });
    if (!["ONAYLANDI", "KISMI_TESLIM"].includes(s.durum)) throw new IslemHatasi("Yalnızca onaylı siparişe teslim girilebilir.");
    const v = z.object({ irsaliyeNo: z.string().min(1, "İrsaliye no zorunlu."), tarih: tarihSema, plaka: opsMetin }).parse(o);
    const gelen = s.kalemler.map((k) => ({ k, miktar: o[`teslim_${k.id}`] ? normalizeSayi(o[`teslim_${k.id}`]!) : "0" })).filter((x) => Number(x.miktar) > 0);
    if (gelen.length === 0) throw new IslemHatasi("Teslim alınan miktarları girin.");
    for (const x of gelen) {
      const kalan = d(x.k.miktar).sub(x.k.teslimAlinan);
      if (d(x.miktar).gt(kalan)) throw new IslemHatasi(`"${x.k.tanim}": kalan sipariş miktarı ${kalan.toString()}; fazlası için yeni talep açın.`);
    }
    const tarih = tarihDate(v.tarih);
    const sonuc = await prisma.$transaction(async (tx) => {
      const depo = await projeDeposu(tx, s.projeId);
      const irs = await tx.irsaliye.create({
        data: {
          irsaliyeNo: v.irsaliyeNo, tarih, tedarikciId: s.tedarikciId, siparisId: s.id, depoId: depo.id, plaka: v.plaka ?? null, teslimAlanId: u.id,
          kalemler: { create: gelen.map((x) => ({ siparisKalemiId: x.k.id, malzemeId: x.k.malzemeId, tanim: x.k.tanim, birim: x.k.birim, miktar: x.miktar, birimFiyat: x.k.birimFiyat })) },
        },
      });
      let tutar = d(0);
      for (const x of gelen) {
        await tx.siparisKalemi.update({ where: { id: x.k.id }, data: { teslimAlinan: { increment: d(x.miktar) } } });
        tutar = tutar.add(kurus(d(x.miktar).mul(x.k.birimFiyat)));
        if (x.k.malzemeId) await tx.stokHareketi.create({ data: { depoId: depo.id, malzemeId: x.k.malzemeId, tip: "GIRIS", tarih, miktar: x.miktar, birimMaliyet: x.k.birimFiyat, kaynakTipi: "IRSALIYE", kaynakId: irs.id, olusturanId: u.id } });
      }
      const guncel = await tx.siparisKalemi.findMany({ where: { siparisId: s.id } });
      const tamam = guncel.every((k) => d(k.teslimAlinan).gte(k.miktar));
      await tx.siparis.update({ where: { id: s.id }, data: { durum: tamam ? "TAMAMLANDI" : "KISMI_TESLIM" } });
      const bilesen = TALEP_BILESEN[s.talep?.tip ?? "MALZEME"];
      await maliyetYaz(tx, { projeId: s.projeId, kaynakTipi: "SATINALMA", kaynakId: irs.id, bilesen, tarih, tutar, aciklama: `${s.no} teslim · irs. ${v.irsaliyeNo}` });
      return { tamam, tutar };
    });
    await auditLog({ userId: u.id, varlik: "Irsaliye", varlikId: s.id, islem: "TESLIM", sonraki: { irsaliyeNo: v.irsaliyeNo, gelen: gelen.map((x) => [x.k.tanim, x.miktar]) } });
    if (s.talepId) revalidatePath(yol(s.talepId));
    return sonuc.tamam ? `Teslim alındı; ${s.no} tamamlandı.` : "Kısmi teslim kaydedildi.";
  });
}

export async function siparisIptal(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const s = await prisma.siparis.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("siparisId")) }, include: { kalemler: true } });
    const u = await islemYetkisi("satinalma:yonet", { projeId: s.projeId });
    if (s.kalemler.some((k) => d(k.teslimAlinan).gt(0))) throw new IslemHatasi("Teslimat başlamış sipariş iptal edilemez.");
    if (["IPTAL", "TAMAMLANDI"].includes(s.durum)) throw new IslemHatasi("Sipariş zaten kapalı.");
    await prisma.$transaction(async (tx) => {
      await tx.siparis.update({ where: { id: s.id }, data: { durum: "IPTAL" } });
      await tx.onayTalebi.updateMany({ where: { belgeId: s.id, durum: "ONAYDA" }, data: { durum: "IPTAL", tamamlanma: new Date() } });
      if (s.teklifId) await tx.teklif.update({ where: { id: s.teklifId }, data: { secildi: false } });
      if (s.talepId) await tx.satinAlmaTalebi.update({ where: { id: s.talepId }, data: { durum: "TEKLIF_TOPLANIYOR" } });
    });
    await auditLog({ userId: u.id, varlik: "Siparis", varlikId: s.id, islem: "IPTAL" });
    if (s.talepId) revalidatePath(yol(s.talepId));
    return `${s.no} iptal edildi; başka bir teklif seçilebilir.`;
  });
}
