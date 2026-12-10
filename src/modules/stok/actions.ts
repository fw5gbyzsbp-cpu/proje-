"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Birim } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { metin, onayKutusu, opsMetin, opsSayi, opsTarih, opsUuid, sayi, tarih, tarihDate, uuid } from "@/lib/sema";
import { d, kurus, normalizeSayi } from "@/lib/para";
import { BIRIM_ETIKET } from "@/lib/birim";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import type { OturumKullanicisi } from "@/modules/auth/oturum";
import { mevcutMiktar, ortalamaMaliyet, stokKilidi, stokYeterli, transferNo } from "./service";

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
const yenile = () => revalidatePath("/depo", "layout");

/** Şantiye deposunda projeye depo yetkisi, merkez depoda genel depo yetkisi */
async function depoYetkisi(depoId: string) {
  const depo = await prisma.depo.findUniqueOrThrow({ where: { id: depoId } });
  const u = await islemYetkisi("depo:yonet", depo.projeId ? { projeId: depo.projeId } : {});
  if (!depo.aktif) throw new IslemHatasi(`${depo.ad} pasif; işlem yapılamaz.`);
  return { u, depo };
}
const bugunMu = (t: Date) => { if (t.getTime() > Date.now()) throw new IslemHatasi("İleri tarihli stok hareketi girilemez."); };

/** Stok hareketinin projeye maliyet etkisi (yalnız transfer/iade; satın alma maliyeti girişte yazılır) */
async function stokMaliyeti(tx: Tx, p: { projeId: string | null; hareketId: string; tarih: Date; tutar: ReturnType<typeof d>; aciklama: string }) {
  if (!p.projeId || p.tutar.isZero()) return;
  await tx.maliyetHareketi.create({ data: { projeId: p.projeId, kaynakTipi: "STOK_CIKIS", kaynakId: p.hareketId, bilesen: "MALZEME", tarih: p.tarih, tutar: p.tutar, tutarTry: p.tutar, aciklama: p.aciklama } });
}

// ---------- Depo ve malzeme kartları ----------

export async function depoKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("depo:yonet");
    const v = z.object({ id: opsUuid, kod: metin("Depo kodu"), ad: metin("Depo adı"), projeId: opsUuid, aktif: onayKutusu }).parse(formNesnesi(fd));
    const kod = v.kod.trim().toUpperCase();
    const cakisan = await prisma.depo.findFirst({ where: { kod, ...(v.id ? { id: { not: v.id } } : {}) } });
    if (cakisan) throw new IslemHatasi(`${kod} kodu kullanılıyor.`);
    const data = { kod, ad: v.ad, projeId: v.projeId ?? null };
    const depo = v.id ? await prisma.depo.update({ where: { id: v.id }, data: { ...data, aktif: v.aktif } }) : await prisma.depo.create({ data });
    await auditLog({ userId: u.id, varlik: "Depo", varlikId: depo.id, islem: v.id ? "UPDATE" : "CREATE", sonraki: depo });
    yenile();
    return `${depo.ad} kaydedildi.`;
  });
}

export async function malzemeKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("depo:yonet");
    const v = z.object({
      id: opsUuid, kod: metin("Malzeme kodu"), ad: metin("Malzeme adı"), grup: opsMetin, birim: z.nativeEnum(Birim),
      paletIcerigi: opsSayi({ min: 0 }), disSistemKodu: opsMetin, stokTakibi: onayKutusu, aktif: onayKutusu,
    }).parse({ ...formNesnesi(fd), ...(fd.get("id") ? {} : { stokTakibi: "on", aktif: "on" }) });
    const kod = v.kod.trim().toUpperCase();
    if (await prisma.malzeme.findFirst({ where: { kod, ...(v.id ? { id: { not: v.id } } : {}) } })) throw new IslemHatasi(`${kod} kodu kullanılıyor.`);
    if (v.id) {
      const once = await prisma.malzeme.findUniqueOrThrow({ where: { id: v.id } });
      if (once.birim !== v.birim && (await prisma.stokHareketi.count({ where: { malzemeId: v.id } }))) throw new IslemHatasi("Hareketi olan malzemenin birimi değiştirilemez; yeni kart açın.");
    }
    const grup = v.grup?.trim() ? await prisma.malzemeGrubu.upsert({ where: { ad: v.grup.trim() }, create: { ad: v.grup.trim() }, update: {} }) : null;
    const data = { kod, ad: v.ad, birim: v.birim, grupId: grup?.id ?? null, paletIcerigi: v.paletIcerigi ?? null, disSistemKodu: v.disSistemKodu ?? null, stokTakibi: v.stokTakibi, aktif: v.aktif };
    const m = v.id ? await prisma.malzeme.update({ where: { id: v.id }, data }) : await prisma.malzeme.create({ data });
    await auditLog({ userId: u.id, varlik: "Malzeme", varlikId: m.id, islem: v.id ? "UPDATE" : "CREATE", sonraki: m });
    yenile();
    return `${m.ad} kaydedildi.`;
  });
}

// ---------- Stok hareketleri ----------

const hareketSema = z.object({
  depoId: uuid, malzemeId: uuid, tarih, miktar: sayi({ min: 0.001 }), aciklama: opsMetin,
});

/** Elle giriş: açılış stoku, bedelsiz/iade gelen malzeme. Maliyete yazılmaz. */
export async function stokGiris(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const v = hareketSema.extend({ birimMaliyet: opsSayi({ min: 0 }), taseronCariId: opsUuid }).parse(o);
    const { u, depo } = await depoYetkisi(v.depoId);
    const t = tarihDate(v.tarih); bugunMu(t);
    const m = await prisma.malzeme.findUniqueOrThrow({ where: { id: v.malzemeId } });
    const h = await prisma.stokHareketi.create({ data: { depoId: depo.id, malzemeId: m.id, tip: "GIRIS", tarih: t, miktar: v.miktar, birimMaliyet: v.birimMaliyet ?? null, taseronCariId: v.taseronCariId ?? null, kaynakTipi: "MANUEL", aciklama: v.aciklama ?? null, olusturanId: u.id } });
    await auditLog({ userId: u.id, varlik: "StokHareketi", varlikId: h.id, islem: "GIRIS", sonraki: h });
    yenile();
    return `${depo.ad}: ${m.ad} +${d(v.miktar).toNumber().toLocaleString("tr-TR")} ${BIRIM_ETIKET[m.birim]} girildi.`;
  });
}

/** Kullanım (imalata / taşerona çıkış) ve tedarikçiye iade */
export async function stokCikis(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const v = hareketSema.extend({ tur: z.enum(["CIKIS", "IADE"]), kesifKalemiId: opsUuid, taseronCariId: opsUuid }).parse(o);
    const { u, depo } = await depoYetkisi(v.depoId);
    const t = tarihDate(v.tarih); bugunMu(t);
    const m = await prisma.malzeme.findUniqueOrThrow({ where: { id: v.malzemeId } });
    const miktar = d(v.miktar);
    await prisma.$transaction(async (tx) => {
      await stokYeterli(tx, depo.id, m.id, miktar, m.ad, BIRIM_ETIKET[m.birim]);
      const ort = await ortalamaMaliyet(tx, depo.id, m.id);
      const h = await tx.stokHareketi.create({
        data: { depoId: depo.id, malzemeId: m.id, tip: v.tur, tarih: t, miktar, birimMaliyet: ort?.toDecimalPlaces(4) ?? null, kesifKalemiId: v.kesifKalemiId ?? null, taseronCariId: v.tur === "CIKIS" ? v.taseronCariId ?? null : null, kaynakTipi: "MANUEL", aciklama: v.aciklama ?? null, olusturanId: u.id },
      });
      // Tedarikçiye iade: şantiyeye yazılmış malzeme maliyeti geri alınır
      if (v.tur === "IADE" && ort) await stokMaliyeti(tx, { projeId: depo.projeId, hareketId: h.id, tarih: t, tutar: kurus(miktar.mul(ort)).neg(), aciklama: `${m.ad} tedarikçiye iade` });
      await auditLog({ userId: u.id, varlik: "StokHareketi", varlikId: h.id, islem: v.tur, sonraki: h }, tx);
    });
    yenile();
    return `${m.ad}: ${miktar.toNumber().toLocaleString("tr-TR")} ${BIRIM_ETIKET[m.birim]} ${v.tur === "IADE" ? "iade edildi" : "kullanıma çıkıldı"}.`;
  });
}

/** Sayım: sayılan miktar girilir, fark SAYIM_FARKI olarak işlenir */
export async function stokSayim(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const v = z.object({ depoId: uuid, malzemeId: uuid, tarih, sayilan: sayi({ min: 0 }), aciklama: opsMetin }).parse(o);
    const { u, depo } = await depoYetkisi(v.depoId);
    const t = tarihDate(v.tarih); bugunMu(t);
    const m = await prisma.malzeme.findUniqueOrThrow({ where: { id: v.malzemeId } });
    const fark = await prisma.$transaction(async (tx) => {
      await stokKilidi(tx, depo.id, m.id);
      const f = d(v.sayilan).sub(await mevcutMiktar(tx, depo.id, m.id));
      if (f.isZero()) return f;
      const h = await tx.stokHareketi.create({ data: { depoId: depo.id, malzemeId: m.id, tip: "SAYIM_FARKI", tarih: t, miktar: f, kaynakTipi: "SAYIM", aciklama: v.aciklama ?? `Sayım: ${v.sayilan}`, olusturanId: u.id } });
      await auditLog({ userId: u.id, varlik: "StokHareketi", varlikId: h.id, islem: "SAYIM", sonraki: h }, tx);
      return f;
    });
    yenile();
    const b = BIRIM_ETIKET[m.birim];
    return fark.isZero() ? `${m.ad}: sayım kayıtla aynı, fark yok.` : `${m.ad}: sayım farkı ${fark.gt(0) ? "+" : ""}${fark.toNumber().toLocaleString("tr-TR")} ${b} işlendi.`;
  });
}

export async function stokHareketSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const h = await prisma.stokHareketi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) }, include: { malzeme: true } });
    if (h.kaynakTipi !== "MANUEL" && h.kaynakTipi !== "SAYIM") throw new IslemHatasi("Bu hareket bir belgeden geliyor (irsaliye, saha girişi, transfer); o belgeden düzeltin.");
    const { u } = await depoYetkisi(h.depoId);
    await prisma.$transaction(async (tx) => {
      await stokKilidi(tx, h.depoId, h.malzemeId);
      const etki = d(h.miktar).mul(h.tip === "GIRIS" || h.tip === "SAYIM_FARKI" ? 1 : -1);
      if ((await mevcutMiktar(tx, h.depoId, h.malzemeId)).sub(etki).lt(0)) throw new IslemHatasi(`${h.malzeme.ad}: bu hareket silinirse stok eksiye düşer.`);
      await tx.maliyetHareketi.deleteMany({ where: { kaynakTipi: "STOK_CIKIS", kaynakId: h.id } });
      await tx.stokHareketi.delete({ where: { id: h.id } });
    });
    await auditLog({ userId: u.id, varlik: "StokHareketi", varlikId: h.id, islem: "DELETE", onceki: h });
    yenile();
    return "Hareket silindi.";
  });
}

// ---------- Depolar arası transfer ----------

async function transferYetkisi(u: OturumKullanicisi | null, depoId: string) { return u ?? (await depoYetkisi(depoId)).u; }

export async function transferOlustur(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const v = z.object({ kaynakDepoId: uuid, hedefDepoId: uuid, aciklama: opsMetin, talepTarihi: opsTarih }).parse(o);
    if (v.kaynakDepoId === v.hedefDepoId) throw new IslemHatasi("Kaynak ve hedef depo aynı olamaz.");
    const { u } = await depoYetkisi(v.hedefDepoId); // talebi malzemeyi isteyen depo açar
    const malzemeler = fd.getAll("t_malzeme").map(String), miktarlar = fd.getAll("t_miktar").map((x) => normalizeSayi(String(x)));
    const kalemler = malzemeler.map((m, i) => ({ malzemeId: m, istenen: miktarlar[i] })).filter((k) => k.malzemeId && Number(k.istenen) > 0);
    if (!kalemler.length) throw new IslemHatasi("En az bir malzeme ve miktar girin.");
    if (new Set(kalemler.map((k) => k.malzemeId)).size !== kalemler.length) throw new IslemHatasi("Aynı malzeme iki kez yazılmış; tek satırda toplayın.");
    for (const k of kalemler) uuid.parse(k.malzemeId);
    const t = await prisma.$transaction(async (tx) => tx.depoTransferTalebi.create({
      data: { no: await transferNo(tx), kaynakDepoId: v.kaynakDepoId, hedefDepoId: v.hedefDepoId, talepTarihi: v.talepTarihi ? tarihDate(v.talepTarihi) : new Date(new Date().toISOString().slice(0, 10)), durum: "ONAYDA", talepEdenId: u.id, aciklama: v.aciklama ?? null, kalemler: { create: kalemler } },
    }));
    await auditLog({ userId: u.id, varlik: "DepoTransferTalebi", varlikId: t.id, islem: "CREATE", sonraki: { no: t.no, kalemler } });
    yenile();
    return `${t.no} transfer talebi oluşturuldu; gönderen depo sevk edecek.`;
  });
}

/** Gönderen depo sevk eder: stoktan düşer (yolda) */
export async function transferSevk(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const t = await prisma.depoTransferTalebi.findUniqueOrThrow({ where: { id: uuid.parse(o.id) }, include: { kalemler: { include: { malzeme: true } }, kaynakDepo: true, hedefDepo: true } });
    const u = await transferYetkisi(null, t.kaynakDepoId);
    if (t.durum !== "ONAYDA" && t.durum !== "ONAYLANDI") throw new IslemHatasi("Bu transfer sevk edilemez.");
    const tarih = o.tarih ? tarihDate(tarih_(o.tarih)) : new Date(new Date().toISOString().slice(0, 10));
    bugunMu(tarih);
    await prisma.$transaction(async (tx) => {
      let adet = 0;
      for (const k of t.kalemler) {
        const miktar = d(normalizeSayi(o[`sevk_${k.id}`] ?? k.istenen.toString()) || 0);
        if (miktar.lt(0)) throw new IslemHatasi("Miktar eksi olamaz.");
        if (miktar.isZero()) continue;
        await stokYeterli(tx, t.kaynakDepoId, k.malzemeId, miktar, k.malzeme.ad, BIRIM_ETIKET[k.malzeme.birim]);
        const ort = await ortalamaMaliyet(tx, t.kaynakDepoId, k.malzemeId);
        const h = await tx.stokHareketi.create({ data: { depoId: t.kaynakDepoId, malzemeId: k.malzemeId, tip: "TRANSFER_CIKIS", tarih, miktar, birimMaliyet: ort?.toDecimalPlaces(4) ?? null, transferTalebiId: t.id, transferGrupId: k.id, kaynakTipi: "TRANSFER", kaynakId: t.id, olusturanId: u.id, aciklama: `${t.no} → ${t.hedefDepo.ad}` } });
        if (ort) await stokMaliyeti(tx, { projeId: t.kaynakDepo.projeId, hareketId: h.id, tarih, tutar: kurus(miktar.mul(ort)).neg(), aciklama: `${k.malzeme.ad} ${t.no} ile ${t.hedefDepo.ad} deposuna gönderildi` });
        await tx.depoTransferKalemi.update({ where: { id: k.id }, data: { sevkEdilen: miktar } });
        adet++;
      }
      if (!adet) throw new IslemHatasi("Sevk edilecek miktar girin.");
      await tx.depoTransferTalebi.update({ where: { id: t.id }, data: { durum: "SEVK_EDILDI", sevkTarihi: tarih } });
    });
    await auditLog({ userId: u.id, varlik: "DepoTransferTalebi", varlikId: t.id, islem: "SEVK" });
    yenile();
    return `${t.no} sevk edildi; ${t.hedefDepo.ad} teslim aldığında stoğuna girecek.`;
  });
}
const tarih_ = (s: string) => tarih.parse(s);

/** Alan depo teslim alır: eksik gelen miktar "yolda kayıp/fire" olarak kalır */
export async function transferTeslim(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const t = await prisma.depoTransferTalebi.findUniqueOrThrow({ where: { id: uuid.parse(o.id) }, include: { kalemler: { include: { malzeme: true } }, kaynakDepo: true, hedefDepo: true, hareketler: true } });
    const u = await transferYetkisi(null, t.hedefDepoId);
    if (t.durum !== "SEVK_EDILDI") throw new IslemHatasi("Yalnızca sevk edilmiş transfer teslim alınır.");
    const tarih = o.tarih ? tarihDate(tarih_(o.tarih)) : new Date(new Date().toISOString().slice(0, 10));
    bugunMu(tarih);
    if (t.sevkTarihi && tarih < t.sevkTarihi) throw new IslemHatasi("Teslim tarihi sevkten önce olamaz.");
    let eksik = 0;
    await prisma.$transaction(async (tx) => {
      for (const k of t.kalemler) {
        if (d(k.sevkEdilen).isZero()) continue;
        const gelen = d(normalizeSayi(o[`teslim_${k.id}`] ?? k.sevkEdilen.toString()) || 0);
        if (gelen.lt(0) || gelen.gt(k.sevkEdilen)) throw new IslemHatasi(`${k.malzeme.ad}: teslim alınan 0 ile sevk edilen (${k.sevkEdilen}) arasında olmalı.`);
        if (gelen.lt(k.sevkEdilen)) eksik++;
        const cikis = t.hareketler.find((h) => h.transferGrupId === k.id && h.tip === "TRANSFER_CIKIS");
        const bm = cikis?.birimMaliyet ?? null;
        if (gelen.gt(0)) {
          const h = await tx.stokHareketi.create({ data: { depoId: t.hedefDepoId, malzemeId: k.malzemeId, tip: "TRANSFER_GIRIS", tarih, miktar: gelen, birimMaliyet: bm, transferTalebiId: t.id, transferGrupId: k.id, kaynakTipi: "TRANSFER", kaynakId: t.id, olusturanId: u.id, aciklama: `${t.no} ← ${t.kaynakDepo.ad}` } });
          if (bm) await stokMaliyeti(tx, { projeId: t.hedefDepo.projeId, hareketId: h.id, tarih, tutar: kurus(gelen.mul(bm)), aciklama: `${k.malzeme.ad} ${t.no} ile ${t.kaynakDepo.ad} deposundan geldi` });
        }
        await tx.depoTransferKalemi.update({ where: { id: k.id }, data: { teslimAlinan: gelen } });
      }
      await tx.depoTransferTalebi.update({ where: { id: t.id }, data: { durum: "TESLIM_ALINDI", teslimTarihi: tarih } });
    });
    await auditLog({ userId: u.id, varlik: "DepoTransferTalebi", varlikId: t.id, islem: "TESLIM" });
    yenile();
    return eksik ? `${t.no} teslim alındı; ${eksik} kalemde eksik var (yolda kayıp/fire olarak kaldı).` : `${t.no} teslim alındı, stoğa girdi.`;
  });
}

/** Talep iptali (sevkten önce) veya sevkin geri alınması (teslimden önce: malzeme gönderen depoya döner) */
export async function transferIptal(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const t = await prisma.depoTransferTalebi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) }, include: { hareketler: true } });
    const u = await transferYetkisi(null, t.durum === "SEVK_EDILDI" ? t.kaynakDepoId : t.hedefDepoId);
    if (!["ONAYDA", "ONAYLANDI", "TASLAK", "SEVK_EDILDI"].includes(t.durum)) throw new IslemHatasi("Teslim alınmış transfer iptal edilemez; ters yönde yeni transfer açın.");
    await prisma.$transaction(async (tx) => {
      if (t.durum === "SEVK_EDILDI") {
        const ids = t.hareketler.map((h) => h.id);
        await tx.maliyetHareketi.deleteMany({ where: { kaynakTipi: "STOK_CIKIS", kaynakId: { in: ids } } });
        await tx.stokHareketi.deleteMany({ where: { id: { in: ids } } });
        await tx.depoTransferKalemi.updateMany({ where: { talepId: t.id }, data: { sevkEdilen: 0 } });
      }
      await tx.depoTransferTalebi.update({ where: { id: t.id }, data: { durum: "IPTAL" } });
    });
    await auditLog({ userId: u.id, varlik: "DepoTransferTalebi", varlikId: t.id, islem: "IPTAL" });
    yenile();
    return t.durum === "SEVK_EDILDI" ? `${t.no} iptal edildi; malzeme gönderen depoya geri döndü.` : `${t.no} iptal edildi.`;
  });
}
