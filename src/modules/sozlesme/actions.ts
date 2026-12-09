"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Birim, FiyatTipi, KesintiTipi, SozlesmeTipi, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { d, kurus, miktar3, normalizeSayi } from "@/lib/para";
import { metin, opsMetin, opsSayi, opsTarih, sayi, tarih as tarihSema, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi, yetkiVar } from "@/modules/yetki/guard";
import { onayBaslat } from "@/modules/onay/service";
import { mevcutKullanici } from "@/modules/auth/oturum";
import { maliyetSil } from "@/modules/saha/service";
import { metrajMiktari } from "./hesap";
import {
  avansBakiyesi, bedelGuncelle, hakedisBagla, hakedisBaglariCoz, hakedisOnaylandi, hakedisYenidenHesapla, sozlesmeNo,
} from "./service";

type Tx = Prisma.TransactionClient;
const yol = (id: string) => `/sozlesmeler/${id}`;
const hYol = (sid: string, hid: string) => `/sozlesmeler/${sid}/hakedis/${hid}`;
const DUZENLENEBILIR = ["TASLAK", "REDDEDILDI"] as const;

async function sozlesmeGetir(id: string) {
  const s = await prisma.sozlesme.findFirst({ where: { id, deletedAt: null } });
  if (!s) throw new IslemHatasi("Sözleşme bulunamadı.");
  return s;
}

const oranlar = {
  kdvOrani: sayi({ min: 0, max: 100 }), teminatOrani: opsSayi({ min: 0, max: 100 }), avansMahsupOrani: opsSayi({ min: 0, max: 100 }),
  stopajOrani: opsSayi({ min: 0, max: 100 }), tevkifatOrani: z.string().optional().refine((v) => !v || /^\d+\/10$/.test(v), "Tevkifat 2/10 biçiminde olmalı."),
};

// ---------------- Sözleşme ----------------

export async function sozlesmeOlustur(_: EylemSonucu, fd: FormData) {
  let hedef: string | null = null;
  const r = await eylem(async () => {
    const o = formNesnesi(fd);
    const projeId = uuid.parse(o.projeId);
    const u = await islemYetkisi("sozlesme:yonet", { projeId });
    const v = z.object({
      cariId: uuid, tip: z.nativeEnum(SozlesmeTipi), fiyatTipi: z.nativeEnum(FiyatTipi), konu: metin("Konu"),
      imzaTarihi: opsTarih, baslangic: opsTarih, bitis: opsTarih, sozlesmeBedeli: opsSayi({ min: 0 }), aciklama: opsMetin,
      kaynak: z.enum(["bos", "kesif", "teklif"]).default("bos"), fiyatKolonu: z.enum(["taseron", "malzeme", "iscilik", "makine", "toplam"]).default("taseron"),
      ...oranlar,
    }).parse(o);

    let kalemler: { pozNo: string | null; tanim: string; birim: Birim; miktar: string; birimFiyat: string; kesifKalemiId: string | null }[] = [];
    if (v.kaynak === "kesif") {
      const kk = await prisma.kesifKalemi.findMany({ where: { grup: false, revizyon: { gecerliButce: true, kesif: { projeId } } }, orderBy: [{ revizyonId: "asc" }, { siraNo: "asc" }] });
      const alan = { taseron: "taseronBirimFiyat", malzeme: "malzemeBirimFiyat", iscilik: "iscilikBirimFiyat", makine: "makineBirimFiyat", toplam: "birimFiyat" } as const;
      kalemler = kk.map((k) => ({ pozNo: k.pozNo, tanim: k.tanim, birim: k.birim, miktar: k.miktar.toString(), birimFiyat: k[alan[v.fiyatKolonu]].toString(), kesifKalemiId: k.id }))
        .filter((k) => d(k.birimFiyat).gt(0));
      if (!kalemler.length) throw new IslemHatasi("Geçerli bütçe keşfinde seçilen fiyat sütununda tutarı olan kalem yok.");
    }
    if (v.kaynak === "teklif") {
      const t = await prisma.projeTeklifi.findFirst({ where: { projeId }, orderBy: { teklifNo: "desc" }, include: { kalemler: { where: { grup: false }, orderBy: { siraNo: "asc" } } } });
      const kabul = await prisma.projeTeklifi.findFirst({ where: { projeId, durum: "KABUL" }, orderBy: { teklifNo: "desc" }, include: { kalemler: { where: { grup: false }, orderBy: { siraNo: "asc" } } } });
      const sec = kabul ?? t;
      if (!sec?.kalemler.length) throw new IslemHatasi("Projede kalemli bir teklif yok.");
      kalemler = sec.kalemler.map((k) => ({ pozNo: k.pozNo, tanim: k.tanim, birim: k.birim, miktar: k.miktar.toString(), birimFiyat: k.teklifBirimFiyat.toString(), kesifKalemiId: k.kesifKalemiId }));
    }

    const s = await prisma.$transaction(async (tx) => {
      const no = await sozlesmeNo(tx);
      const s = await tx.sozlesme.create({
        data: {
          no, projeId, cariId: v.cariId, tip: v.tip, fiyatTipi: v.fiyatTipi, konu: v.konu,
          imzaTarihi: v.imzaTarihi ? tarihDate(v.imzaTarihi) : null, baslangic: v.baslangic ? tarihDate(v.baslangic) : null, bitis: v.bitis ? tarihDate(v.bitis) : null,
          sozlesmeBedeli: kurus(v.sozlesmeBedeli ?? 0), kdvOrani: v.kdvOrani, teminatOrani: v.teminatOrani ?? 0, avansMahsupOrani: v.avansMahsupOrani ?? 0,
          stopajOrani: v.stopajOrani ?? 0, tevkifatOrani: v.tevkifatOrani || null, aciklama: v.aciklama ?? null,
          kalemler: { create: kalemler.map((k, i) => ({ siraNo: i + 1, pozNo: k.pozNo, tanim: k.tanim, birim: k.birim, miktar: miktar3(k.miktar), birimFiyat: kurus(k.birimFiyat), tutar: kurus(d(k.miktar).mul(k.birimFiyat)), kesifKalemiId: k.kesifKalemiId })) },
        },
      });
      await bedelGuncelle(tx, s.id);
      await auditLog({ userId: u.id, varlik: "Sozlesme", varlikId: s.id, islem: "CREATE", sonraki: { no, tip: v.tip, kalem: kalemler.length } }, tx);
      return s;
    });
    hedef = yol(s.id);
    return `${s.no} oluşturuldu.`;
  });
  if (hedef) redirect(hedef);
  return r;
}

export async function sozlesmeGuncelle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const s = await sozlesmeGetir(uuid.parse(o.sozlesmeId));
    const u = await islemYetkisi("sozlesme:yonet", { projeId: s.projeId });
    if (!DUZENLENEBILIR.includes(s.durum as never)) throw new IslemHatasi("Onaylı sözleşme yalnızca zeyilname ile değiştirilebilir.");
    const v = z.object({ konu: metin("Konu"), fiyatTipi: z.nativeEnum(FiyatTipi), imzaTarihi: opsTarih, baslangic: opsTarih, bitis: opsTarih, sozlesmeBedeli: opsSayi({ min: 0 }), aciklama: opsMetin, ...oranlar }).parse(o);
    await prisma.$transaction(async (tx) => {
      await tx.sozlesme.update({
        where: { id: s.id },
        data: {
          konu: v.konu, fiyatTipi: v.fiyatTipi, imzaTarihi: v.imzaTarihi ? tarihDate(v.imzaTarihi) : null, baslangic: v.baslangic ? tarihDate(v.baslangic) : null, bitis: v.bitis ? tarihDate(v.bitis) : null,
          sozlesmeBedeli: kurus(v.sozlesmeBedeli ?? 0), kdvOrani: v.kdvOrani, teminatOrani: v.teminatOrani ?? 0, avansMahsupOrani: v.avansMahsupOrani ?? 0,
          stopajOrani: v.stopajOrani ?? 0, tevkifatOrani: v.tevkifatOrani || null, aciklama: v.aciklama ?? null,
        },
      });
      await bedelGuncelle(tx, s.id);
      await auditLog({ userId: u.id, varlik: "Sozlesme", varlikId: s.id, islem: "UPDATE", onceki: s, sonraki: v }, tx);
    });
    revalidatePath(yol(s.id));
    return "Sözleşme bilgileri kaydedildi.";
  });
}

export async function sozlesmeKalemEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const s = await sozlesmeGetir(uuid.parse(o.sozlesmeId));
    await islemYetkisi("sozlesme:yonet", { projeId: s.projeId });
    if (!DUZENLENEBILIR.includes(s.durum as never)) throw new IslemHatasi("Onaylı sözleşmeye kalem zeyilname ile eklenir.");
    const v = z.object({ pozNo: opsMetin, tanim: metin("Tanım"), birim: z.nativeEnum(Birim, { errorMap: () => ({ message: "Birim seçin." }) }), miktar: sayi({ min: 0.001 }), birimFiyat: sayi({ min: 0 }) }).parse(o);
    await prisma.$transaction(async (tx) => {
      const son = await tx.sozlesmeKalemi.aggregate({ where: { sozlesmeId: s.id }, _max: { siraNo: true } });
      await tx.sozlesmeKalemi.create({ data: { sozlesmeId: s.id, siraNo: (son._max.siraNo ?? 0) + 1, pozNo: v.pozNo || null, tanim: v.tanim, birim: v.birim, miktar: miktar3(v.miktar), birimFiyat: kurus(v.birimFiyat), tutar: kurus(d(v.miktar).mul(v.birimFiyat)) } });
      await bedelGuncelle(tx, s.id);
    });
    revalidatePath(yol(s.id));
    return `"${v.tanim}" eklendi.`;
  });
}

export async function sozlesmeKalemSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const k = await prisma.sozlesmeKalemi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) }, include: { sozlesme: true, _count: { select: { yesilDefter: true, hakedisKalemleri: true } } } });
    await islemYetkisi("sozlesme:yonet", { projeId: k.sozlesme.projeId });
    if (!DUZENLENEBILIR.includes(k.sozlesme.durum as never)) throw new IslemHatasi("Onaylı sözleşmeden kalem silinemez.");
    if (k._count.yesilDefter || k._count.hakedisKalemleri) throw new IslemHatasi("Bu kaleme metraj veya hakediş girilmiş; silinemez.");
    await prisma.$transaction(async (tx) => {
      await tx.sozlesmeKalemi.delete({ where: { id: k.id } });
      await bedelGuncelle(tx, k.sozlesmeId);
    });
    revalidatePath(yol(k.sozlesmeId));
    return "Kalem silindi.";
  });
}

export async function sozlesmeOnayaGonder(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const s = await sozlesmeGetir(uuid.parse(fd.get("sozlesmeId")));
    const u = await islemYetkisi("sozlesme:yonet", { projeId: s.projeId });
    if (!DUZENLENEBILIR.includes(s.durum as never)) throw new IslemHatasi("Sözleşme zaten onay sürecinde.");
    const cari = await prisma.cari.findUniqueOrThrow({ where: { id: s.cariId } });
    if (d(s.sozlesmeBedeli).lte(0)) throw new IslemHatasi("Sözleşme bedeli sıfır: kalem ekleyin veya götürü bedel girin.");
    const mesaj = await prisma.$transaction(async (tx) => {
      const b = await onayBaslat(tx, { belgeTipi: "SOZLESME", belgeId: s.id, projeId: s.projeId, tutar: s.sozlesmeBedeli, ozet: `${s.no} · ${cari.unvan} · ${s.konu}`, baslatanId: u.id });
      if (b.durum === "OTOMATIK") {
        await tx.sozlesme.update({ where: { id: s.id }, data: { durum: "ONAYLANDI" } });
        return `${s.no} onaylandı (onay kuralı tanımlı değil).`;
      }
      await tx.sozlesme.update({ where: { id: s.id }, data: { durum: "ONAYDA" } });
      return `${s.no} onaya gönderildi (${b.ilkAdim.role?.ad ?? b.ilkAdim.user?.adSoyad}).`;
    });
    await auditLog({ userId: u.id, varlik: "Sozlesme", varlikId: s.id, islem: "ONAYA_GONDER" });
    revalidatePath(yol(s.id));
    return mesaj;
  });
}

export async function sozlesmeSil(_: EylemSonucu, fd: FormData) {
  let hedef: string | null = null;
  const r = await eylem(async () => {
    const s = await sozlesmeGetir(uuid.parse(fd.get("id")));
    const u = await islemYetkisi("sozlesme:yonet", { projeId: s.projeId });
    const hk = await prisma.hakedis.count({ where: { sozlesmeId: s.id } });
    if (hk) throw new IslemHatasi("Hakedişi olan sözleşme silinemez.");
    await prisma.$transaction(async (tx) => {
      await tx.sozlesme.update({ where: { id: s.id }, data: { deletedAt: new Date(), durum: "IPTAL" } });
      await tx.onayTalebi.updateMany({ where: { belgeTipi: "SOZLESME", belgeId: s.id, durum: "ONAYDA" }, data: { durum: "IPTAL", tamamlanma: new Date() } });
      await auditLog({ userId: u.id, varlik: "Sozlesme", varlikId: s.id, islem: "DELETE", onceki: s }, tx);
    });
    hedef = `/projeler/${s.projeId}/sozlesmeler`;
    return `${s.no} silindi.`;
  });
  if (hedef) redirect(hedef);
  return r;
}

// ---------------- Zeyilname & avans ----------------

export async function zeyilnameEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const s = await sozlesmeGetir(uuid.parse(o.sozlesmeId));
    const u = await islemYetkisi("sozlesme:yonet", { projeId: s.projeId });
    if (s.durum !== "ONAYLANDI") throw new IslemHatasi("Zeyilname onaylı sözleşmeye eklenir; taslakta sözleşmeyi doğrudan düzenleyin.");
    const v = z.object({
      tarih: tarihSema, konu: metin("Konu"), yeniBitis: opsTarih, bedelFarki: z.string().optional(), aciklama: opsMetin,
      k_tanim: opsMetin, k_birim: z.string().optional(), k_miktar: opsSayi({ min: 0.001 }), k_birimFiyat: opsSayi({ min: 0 }),
    }).parse(o);
    const kalemVar = !!v.k_tanim?.trim();
    if (kalemVar && (!(v.k_birim! in Birim) || v.k_miktar === undefined || v.k_birimFiyat === undefined)) throw new IslemHatasi("Yeni kalem için birim, miktar ve birim fiyat girin.");
    const fark = kalemVar ? kurus(d(v.k_miktar!).mul(v.k_birimFiyat!)) : kurus(normalizeSayi(v.bedelFarki ?? "") || 0);
    await prisma.$transaction(async (tx) => {
      const son = await tx.zeyilname.aggregate({ where: { sozlesmeId: s.id }, _max: { no: true } });
      const z1 = await tx.zeyilname.create({ data: { sozlesmeId: s.id, no: (son._max.no ?? 0) + 1, tarih: tarihDate(v.tarih), konu: v.konu, bedelFarki: fark, yeniBitis: v.yeniBitis ? tarihDate(v.yeniBitis) : null, aciklama: v.aciklama ?? null } });
      if (kalemVar) {
        const sk = await tx.sozlesmeKalemi.aggregate({ where: { sozlesmeId: s.id }, _max: { siraNo: true } });
        await tx.sozlesmeKalemi.create({ data: { sozlesmeId: s.id, zeyilnameId: z1.id, siraNo: (sk._max.siraNo ?? 0) + 1, tanim: v.k_tanim!.trim(), birim: v.k_birim as Birim, miktar: miktar3(v.k_miktar!), birimFiyat: kurus(v.k_birimFiyat!), tutar: fark } });
      }
      if (v.yeniBitis) await tx.sozlesme.update({ where: { id: s.id }, data: { bitis: tarihDate(v.yeniBitis) } });
      await auditLog({ userId: u.id, varlik: "Zeyilname", varlikId: z1.id, islem: "CREATE", sonraki: { sozlesme: s.no, ...v } }, tx);
    });
    revalidatePath(yol(s.id));
    return "Zeyilname eklendi.";
  });
}

export async function avansEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const s = await sozlesmeGetir(uuid.parse(o.sozlesmeId));
    const u = await islemYetkisi("sozlesme:yonet", { projeId: s.projeId });
    if (s.durum !== "ONAYLANDI") throw new IslemHatasi("Avans onaylı sözleşmeye girilir.");
    const v = z.object({ tarih: tarihSema, tutar: sayi({ min: 0.01 }), aciklama: opsMetin }).parse(o);
    const a = await prisma.avans.create({ data: { sozlesmeId: s.id, yon: s.tip === "ISVEREN" ? "ALINAN" : "VERILEN", tarih: tarihDate(v.tarih), tutar: kurus(v.tutar), aciklama: v.aciklama ?? null } });
    await auditLog({ userId: u.id, varlik: "Avans", varlikId: a.id, islem: "CREATE", sonraki: v });
    revalidatePath(yol(s.id));
    return "Avans kaydedildi; sonraki hakedişlerden mahsup edilecek.";
  });
}

export async function avansSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const a = await prisma.avans.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) }, include: { sozlesme: true } });
    const u = await islemYetkisi("sozlesme:yonet", { projeId: a.sozlesme.projeId });
    const bakiye = await avansBakiyesi(prisma, a.sozlesmeId);
    if (bakiye.sub(a.tutar).lt(0)) throw new IslemHatasi("Bu avans hakedişlerde mahsup edilmiş; silinemez.");
    await prisma.avans.delete({ where: { id: a.id } });
    await auditLog({ userId: u.id, varlik: "Avans", varlikId: a.id, islem: "DELETE", onceki: a });
    revalidatePath(yol(a.sozlesmeId));
    return "Avans silindi.";
  });
}

// ---------------- Yeşil defter ----------------

const olcu = z.string().optional().transform((v) => (v && v.trim() ? normalizeSayi(v) : undefined)).refine((v) => v === undefined || /^\d+(\.\d+)?$/.test(v), "Ölçüler sayı olmalı.");

export async function yesilDefterEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const k = await prisma.sozlesmeKalemi.findUniqueOrThrow({ where: { id: uuid.parse(o.sozlesmeKalemiId) }, include: { sozlesme: true } });
    const u = await islemYetkisi("hakedis:hazirla", { projeId: k.sozlesme.projeId });
    if (k.sozlesme.durum !== "ONAYLANDI") throw new IslemHatasi("Yeşil defter onaylı sözleşmeye girilir.");
    const v = z.object({ tarih: tarihSema, mahal: opsMetin, aciklama: opsMetin, adet: olcu, en: olcu, boy: olcu, yukseklik: olcu, miktar: olcu }).parse(o);
    const m = metrajMiktari(v);
    if (!m || m.lte(0)) throw new IslemHatasi("Ölçü (adet × en × boy × yükseklik) veya miktar girin.");
    const tarih = tarihDate(v.tarih);
    const acik = await prisma.hakedis.findFirst({ where: { sozlesmeId: k.sozlesmeId, durum: { in: ["ONAYDA", "ONAYLANDI", "ODENDI"] }, donemBitis: { gte: tarih } } });
    if (acik) throw new IslemHatasi(`${acik.no}. hakediş bu tarihi kapsıyor ve onay sürecinde/onaylı. Tarihi sonraki döneme verin.`);
    await prisma.$transaction(async (tx) => {
      const y = await tx.yesilDefterKaydi.create({
        data: {
          sozlesmeKalemiId: k.id, tarih, mahal: v.mahal || null, aciklama: v.aciklama || null, miktar: miktar3(m),
          adet: v.adet ?? null, en: v.en ?? null, boy: v.boy ?? null, yukseklik: v.yukseklik ?? null,
        },
      });
      await auditLog({ userId: u.id, varlik: "YesilDefterKaydi", varlikId: y.id, islem: "CREATE", sonraki: { kalem: k.tanim, miktar: m.toString() } }, tx);
      await taslakHakedisleriYenile(tx, k.sozlesmeId);
    });
    revalidatePath(yol(k.sozlesmeId));
    return `${k.tanim}: ${miktar3(m).toString()} eklendi.`;
  });
}

export async function yesilDefterSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const y = await prisma.yesilDefterKaydi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) }, include: { sozlesmeKalemi: { include: { sozlesme: true } }, hakedis: true } });
    const s = y.sozlesmeKalemi.sozlesme;
    const u = await islemYetkisi("hakedis:hazirla", { projeId: s.projeId });
    if (y.hakedis && !DUZENLENEBILIR.includes(y.hakedis.durum as never)) throw new IslemHatasi(`Bu metraj ${y.hakedis.no}. hakedişte ödenmiş/onayda; silinemez.`);
    await prisma.$transaction(async (tx) => {
      await tx.yesilDefterKaydi.delete({ where: { id: y.id } });
      await auditLog({ userId: u.id, varlik: "YesilDefterKaydi", varlikId: y.id, islem: "DELETE", onceki: y }, tx);
      await taslakHakedisleriYenile(tx, s.id);
    });
    revalidatePath(yol(s.id));
    return "Metraj silindi.";
  });
}

/** Sözleşme kalemine bağlanmış, henüz yeşil deftere geçmemiş imalat kayıtlarını aktarır */
export async function imalattanAktar(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const s = await sozlesmeGetir(uuid.parse(fd.get("sozlesmeId")));
    const u = await islemYetkisi("hakedis:hazirla", { projeId: s.projeId });
    if (s.durum !== "ONAYLANDI") throw new IslemHatasi("Yeşil defter onaylı sözleşmeye girilir.");
    const kayitlar = await prisma.imalatKaydi.findMany({ where: { deletedAt: null, sozlesmeKalemi: { sozlesmeId: s.id }, yesilDefterKayitlari: { none: {} } }, orderBy: { tarih: "asc" } });
    if (!kayitlar.length) throw new IslemHatasi("Aktarılacak imalat kaydı yok (imalat girerken sözleşme kalemi seçilmiş olmalı).");
    const kapanan = await prisma.hakedis.findFirst({ where: { sozlesmeId: s.id, durum: { in: ["ONAYDA", "ONAYLANDI", "ODENDI"] } }, orderBy: { donemBitis: "desc" } });
    const uygun = kayitlar.filter((k) => !kapanan || k.tarih > kapanan.donemBitis);
    if (!uygun.length) throw new IslemHatasi("İmalat kayıtlarının tarihi onaylı hakediş dönemine düşüyor.");
    await prisma.$transaction(async (tx) => {
      await tx.yesilDefterKaydi.createMany({
        data: uygun.map((k) => ({
          sozlesmeKalemiId: k.sozlesmeKalemiId!, imalatKaydiId: k.id, tarih: k.tarih, mahal: k.mahal, aciklama: k.aciklama ?? k.tanim, miktar: k.miktar,
          adet: k.olcuAdet, en: k.olcuEn, boy: k.olcuBoy, yukseklik: k.olcuYukseklik,
        })),
      });
      await auditLog({ userId: u.id, varlik: "Sozlesme", varlikId: s.id, islem: "IMALAT_AKTAR", sonraki: { adet: uygun.length } }, tx);
      await taslakHakedisleriYenile(tx, s.id);
    });
    revalidatePath(yol(s.id));
    return `${uygun.length} imalat kaydı yeşil deftere aktarıldı.${uygun.length < kayitlar.length ? ` (${kayitlar.length - uygun.length} kayıt onaylı dönemde kaldığı için atlandı)` : ""}`;
  });
}

/** Açık (taslak/reddedilmiş) hakedişi yeni kayıtlarla yeniden bağlar ve hesaplar */
async function taslakHakedisleriYenile(tx: Tx, sozlesmeId: string) {
  const acik = await tx.hakedis.findMany({ where: { sozlesmeId, durum: { in: ["TASLAK", "REDDEDILDI"] } } });
  for (const h of acik) {
    await hakedisBagla(tx, h.id);
    await hakedisYenidenHesapla(tx, h.id);
  }
}

// ---------------- Hakediş ----------------

async function hakedisGetir(id: string) {
  const h = await prisma.hakedis.findUniqueOrThrow({ where: { id }, include: { sozlesme: true } });
  return h;
}

export async function hakedisOlustur(_: EylemSonucu, fd: FormData) {
  let hedef: string | null = null;
  const r = await eylem(async () => {
    const o = formNesnesi(fd);
    const s = await sozlesmeGetir(uuid.parse(o.sozlesmeId));
    const u = await islemYetkisi("hakedis:hazirla", { projeId: s.projeId });
    if (s.durum !== "ONAYLANDI") throw new IslemHatasi("Hakediş onaylı sözleşmeye hazırlanır.");
    const v = z.object({ donemBaslangic: tarihSema, donemBitis: tarihSema, aciklama: opsMetin }).parse(o);
    const bas = tarihDate(v.donemBaslangic), bit = tarihDate(v.donemBitis);
    if (bit < bas) throw new IslemHatasi("Dönem sonu başlangıçtan önce olamaz.");
    const h = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7340104::int, hashtext(${s.id}))`;
      const acik = await tx.hakedis.findFirst({ where: { sozlesmeId: s.id, durum: { in: ["TASLAK", "ONAYDA", "REDDEDILDI"] } } });
      if (acik) throw new IslemHatasi(`${acik.no}. hakediş henüz sonuçlanmadı; önce onu tamamlayın.`);
      const son = await tx.hakedis.findFirst({ where: { sozlesmeId: s.id }, orderBy: { no: "desc" } });
      if (son && bit <= son.donemBitis) throw new IslemHatasi(`Dönem sonu, ${son.no}. hakedişin dönem sonundan sonra olmalı.`);
      const h = await tx.hakedis.create({
        data: { sozlesmeId: s.id, no: (son?.no ?? 0) + 1, donemBaslangic: bas, donemBitis: bit, aciklama: v.aciklama ?? null, kumulatifIsTutari: 0, oncekiIsTutari: 0, buDonemIsTutari: 0, kdvTutari: 0, toplamKesinti: 0, odenecekNetTutar: 0 },
      });
      await hakedisBagla(tx, h.id);
      await hakedisYenidenHesapla(tx, h.id);
      await auditLog({ userId: u.id, varlik: "Hakedis", varlikId: h.id, islem: "CREATE", sonraki: { sozlesme: s.no, no: h.no, ...v } }, tx);
      return h;
    });
    hedef = hYol(s.id, h.id);
    return `${h.no}. hakediş hazırlandı.`;
  });
  if (hedef) redirect(hedef);
  return r;
}

async function duzenlenebilirHakedis(id: string) {
  const h = await hakedisGetir(id);
  const u = await islemYetkisi("hakedis:hazirla", { projeId: h.sozlesme.projeId });
  if (!DUZENLENEBILIR.includes(h.durum as never)) throw new IslemHatasi("Onaya gönderilmiş hakediş değiştirilemez.");
  return { h, u };
}

export async function hakedisMiktarKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const { h, u } = await duzenlenebilirHakedis(uuid.parse(fd.get("hakedisId")));
    const elle = new Map<string, string>();
    for (const [ad, deger] of fd.entries()) {
      if (!ad.startsWith("kum_")) continue;
      const n = normalizeSayi(String(deger));
      if (!/^\d+(\.\d+)?$/.test(n)) throw new IslemHatasi("Kümülatif miktarlar sayı olmalı.");
      elle.set(ad.slice(4), n);
    }
    const sifirla = fd.get("sifirla") === "1";
    await prisma.$transaction(async (tx) => {
      if (sifirla) await tx.hakedisKalemi.updateMany({ where: { hakedisId: h.id }, data: { elleDuzeltildi: false } });
      const ff = fd.get("fiyatFarki");
      if (ff !== null) await tx.hakedis.update({ where: { id: h.id }, data: { fiyatFarki: kurus(normalizeSayi(String(ff)) || 0), aciklama: fd.get("aciklama")?.toString().trim() || null } });
      await hakedisBagla(tx, h.id);
      await hakedisYenidenHesapla(tx, h.id, sifirla ? undefined : elle);
      await auditLog({ userId: u.id, varlik: "Hakedis", varlikId: h.id, islem: "UPDATE", sonraki: { elle: Object.fromEntries(elle), sifirla } }, tx);
    });
    revalidatePath(hYol(h.sozlesmeId, h.id));
    return sifirla ? "Miktarlar yeşil defterden yeniden hesaplandı." : "Hakediş yeniden hesaplandı.";
  });
}

export async function hakedisKesintiEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const { h, u } = await duzenlenebilirHakedis(uuid.parse(o.hakedisId));
    const v = z.object({ tip: z.nativeEnum(KesintiTipi), aciklama: opsMetin, tutar: sayi({ min: 0.01 }) }).parse(o);
    if (v.tip === "AVANS_MAHSUBU" || v.tip === "TEMINAT") throw new IslemHatasi("Avans mahsubu ve teminat sözleşme oranlarından otomatik hesaplanır.");
    await prisma.$transaction(async (tx) => {
      await tx.hakedisKesinti.create({ data: { hakedisId: h.id, tip: v.tip, aciklama: v.aciklama || null, tutar: kurus(v.tutar), elle: true } });
      await hakedisYenidenHesapla(tx, h.id);
      await auditLog({ userId: u.id, varlik: "Hakedis", varlikId: h.id, islem: "KESINTI_EKLE", sonraki: v }, tx);
    });
    revalidatePath(hYol(h.sozlesmeId, h.id));
    return "Kesinti eklendi.";
  });
}

export async function hakedisKesintiSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const k = await prisma.hakedisKesinti.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) } });
    if (!k.elle) throw new IslemHatasi("Otomatik kesintiler sözleşme oranlarından gelir; silinemez.");
    const { h } = await duzenlenebilirHakedis(k.hakedisId);
    await prisma.$transaction(async (tx) => {
      await tx.hakedisKesinti.delete({ where: { id: k.id } });
      await hakedisYenidenHesapla(tx, h.id);
    });
    revalidatePath(hYol(h.sozlesmeId, h.id));
    return "Kesinti silindi.";
  });
}

export async function hakedisOnayaGonder(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const { h, u } = await duzenlenebilirHakedis(uuid.parse(fd.get("hakedisId")));
    const cari = await prisma.cari.findUniqueOrThrow({ where: { id: h.sozlesme.cariId } });
    const mesaj = await prisma.$transaction(async (tx) => {
      await hakedisBagla(tx, h.id);
      const g = await hakedisYenidenHesapla(tx, h.id);
      const tutar = d(g.buDonemIsTutari).add(g.fiyatFarki);
      if (tutar.lte(0) && d(g.odenecekNetTutar).lte(0)) throw new IslemHatasi("Bu dönemde iş tutarı yok; önce yeşil deftere metraj girin.");
      const b = await onayBaslat(tx, { belgeTipi: "HAKEDIS", belgeId: h.id, projeId: h.sozlesme.projeId, tutar, ozet: `${h.sozlesme.no} · ${h.no}. hakediş · ${cari.unvan}`, baslatanId: u.id });
      if (b.durum === "OTOMATIK") {
        await hakedisOnaylandi(tx, h.id);
        return `${h.no}. hakediş onaylandı (onay kuralı tanımlı değil).`;
      }
      await tx.hakedis.update({ where: { id: h.id }, data: { durum: "ONAYDA" } });
      return `${h.no}. hakediş onaya gönderildi (${b.ilkAdim.role?.ad ?? b.ilkAdim.user?.adSoyad}).`;
    });
    await auditLog({ userId: u.id, varlik: "Hakedis", varlikId: h.id, islem: "ONAYA_GONDER" });
    revalidatePath(hYol(h.sozlesmeId, h.id));
    revalidatePath(yol(h.sozlesmeId));
    return mesaj;
  });
}

export async function hakedisOdendi(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const h = await hakedisGetir(uuid.parse(fd.get("hakedisId")));
    // Ödemeyi muhasebe (finans:yonet, proje ekibinde olmasa da) veya hakediş onaylayan işaretler
    const ku = await mevcutKullanici();
    const finansci = !!ku && yetkiVar(ku, "finans:yonet");
    const u = await islemYetkisi(finansci ? "finans:yonet" : "hakedis:onayla", finansci ? {} : { projeId: h.sozlesme.projeId });
    if (h.durum !== "ONAYLANDI") throw new IslemHatasi("Yalnızca onaylı hakediş ödendi işaretlenebilir.");
    const t = tarihSema.parse(fd.get("odemeTarihi"));
    const hesap = fd.get("hesap")?.toString() || "";
    if (hesap && !yetkiVar(u, "finans:yonet")) throw new IslemHatasi("Banka/kasa hareketi için finans yetkisi gerekli.");
    const gelir = h.sozlesme.tip === "ISVEREN";
    await prisma.$transaction(async (tx) => {
      await tx.hakedis.update({ where: { id: h.id }, data: { durum: "ODENDI", odemeTarihi: tarihDate(t) } });
      if (hesap) {
        const [tur, id] = hesap.split(":");
        uuid.parse(id);
        await tx.finansHareketi.create({
          data: {
            tip: gelir ? "TAHSILAT" : "ODEME", tarih: tarihDate(t), bankaHesabiId: tur === "B" ? id : null, kasaId: tur === "K" ? id : null,
            cariId: h.sozlesme.cariId, projeId: h.sozlesme.projeId, hakedisId: h.id, tutar: h.odenecekNetTutar, belgeNo: `${h.sozlesme.no}/${h.no}`, aciklama: `${h.no}. hakediş`, olusturanId: u.id,
          },
        });
      }
      await auditLog({ userId: u.id, varlik: "Hakedis", varlikId: h.id, islem: "ODENDI", sonraki: { odemeTarihi: t, hesap } }, tx);
    });
    revalidatePath(hYol(h.sozlesmeId, h.id));
    revalidatePath(yol(h.sozlesmeId));
    return `${h.no}. hakediş ${h.sozlesme.tip === "ISVEREN" ? "tahsil edildi" : "ödendi"} olarak işaretlendi.`;
  });
}

export async function hakedisSil(_: EylemSonucu, fd: FormData) {
  let hedef: string | null = null;
  const r = await eylem(async () => {
    const { h, u } = await duzenlenebilirHakedis(uuid.parse(fd.get("id")));
    const son = await prisma.hakedis.findFirst({ where: { sozlesmeId: h.sozlesmeId }, orderBy: { no: "desc" } });
    if (son?.id !== h.id) throw new IslemHatasi("Yalnızca son hakediş silinebilir.");
    await prisma.$transaction(async (tx) => {
      await hakedisBaglariCoz(tx, h.id);
      await maliyetSil(tx, "HAKEDIS", h.id);
      await tx.onayTalebi.updateMany({ where: { belgeTipi: "HAKEDIS", belgeId: h.id, durum: "ONAYDA" }, data: { durum: "IPTAL", tamamlanma: new Date() } });
      await tx.hakedis.delete({ where: { id: h.id } });
      await auditLog({ userId: u.id, varlik: "Hakedis", varlikId: h.id, islem: "DELETE", onceki: { no: h.no, sozlesme: h.sozlesme.no } }, tx);
    });
    hedef = yol(h.sozlesmeId);
    return `${h.no}. hakediş silindi.`;
  });
  if (hedef) redirect(hedef);
  return r;
}
