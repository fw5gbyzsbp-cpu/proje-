"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Birim } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { opsMetin, opsSayi, opsUuid, tarih as tarihSema, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { sahaTarihKontrol } from "@/modules/saha/service";
import { olcuMiktari } from "@/modules/malzemegiris/hesap";

const yol = (projeId: string) => `/projeler/${projeId}/imalat`;

export async function imalatEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const projeId = uuid.parse(o.projeId);
    const u = await islemYetkisi("saha:giris", { projeId });
    const v = z.object({
      tarih: tarihSema, kesifKalemiId: opsUuid, tanim: opsMetin, birim: z.nativeEnum(Birim).optional(), mahal: opsMetin, taseronCariId: opsUuid, sozlesmeKalemiId: opsUuid,
      miktar: opsSayi({ min: 0 }), olcuAdet: opsSayi({ min: 0 }), olcuEn: opsSayi({ min: 0 }), olcuBoy: opsSayi({ min: 0 }), olcuYukseklik: opsSayi({ min: 0 }), aciklama: opsMetin,
    }).parse(o);
    const kalem = v.kesifKalemiId ? await prisma.kesifKalemi.findUnique({ where: { id: v.kesifKalemiId }, include: { revizyon: { include: { kesif: true } } } }) : null;
    if (kalem && kalem.revizyon.kesif.projeId !== projeId) throw new IslemHatasi("Kalem bu projeye ait değil.");
    const sk = v.sozlesmeKalemiId ? await prisma.sozlesmeKalemi.findUnique({ where: { id: v.sozlesmeKalemiId }, include: { sozlesme: true } }) : null;
    if (sk && (sk.sozlesme.projeId !== projeId || sk.sozlesme.durum !== "ONAYLANDI")) throw new IslemHatasi("Sözleşme kalemi bu projenin onaylı sözleşmesine ait değil.");
    const tanim = kalem?.tanim ?? sk?.tanim ?? v.tanim;
    const birim = kalem?.birim ?? sk?.birim ?? v.birim;
    if (!tanim || !birim) throw new IslemHatasi("Keşif kalemi seçin veya tanım ve birim girin.");
    const olcu = olcuMiktari({ adet: v.olcuAdet, en: v.olcuEn, boy: v.olcuBoy, yukseklik: v.olcuYukseklik });
    const miktar = v.miktar ?? olcu?.toString();
    if (!miktar || Number(miktar) <= 0) throw new IslemHatasi("Miktar girin veya ölçüleri (adet × en × boy × yükseklik) doldurun.");
    const tarih = tarihDate(v.tarih);
    await sahaTarihKontrol(u, projeId, tarih);
    const k = await prisma.imalatKaydi.create({
      data: {
        projeId, tarih, kesifKalemiId: kalem?.id ?? sk?.kesifKalemiId ?? null, sozlesmeKalemiId: sk?.id ?? null,
        taseronCariId: v.taseronCariId ?? (sk?.sozlesme.tip === "TASERON" ? sk.sozlesme.cariId : null), tanim, birim, miktar, mahal: v.mahal ?? null,
        olcuAdet: v.olcuAdet ?? null, olcuEn: v.olcuEn ?? null, olcuBoy: v.olcuBoy ?? null, olcuYukseklik: v.olcuYukseklik ?? null, aciklama: v.aciklama ?? null, olusturanId: u.id,
      },
    });
    await auditLog({ userId: u.id, varlik: "ImalatKaydi", varlikId: k.id, islem: "CREATE", sonraki: k });
    revalidatePath(yol(projeId));
    return `İmalat kaydedildi: ${Number(miktar).toLocaleString("tr-TR", { maximumFractionDigits: 3 })} — ${tanim}`;
  });
}

export async function imalatSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const k = await prisma.imalatKaydi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) }, include: { ilerlemeFisi: true } });
    const u = await islemYetkisi("saha:giris", { projeId: k.projeId });
    await sahaTarihKontrol(u, k.projeId, k.tarih);
    if (k.ilerlemeFisi?.durum === "ONAYLANDI") throw new IslemHatasi(`Onaylı ilerleme fişi ${k.ilerlemeFisi.no} içindeki kayıt silinemez.`);
    await prisma.imalatKaydi.update({ where: { id: k.id }, data: { deletedAt: new Date(), version: { increment: 1 }, ilerlemeFisiId: null } });
    await auditLog({ userId: u.id, varlik: "ImalatKaydi", varlikId: k.id, islem: "DELETE", onceki: k });
    revalidatePath(yol(k.projeId));
    return "İmalat kaydı silindi.";
  });
}

/** Tarih aralığındaki fişlenmemiş imalatları bir ilerleme fişinde toplar */
export async function ilerlemeFisiOlustur(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const projeId = uuid.parse(o.projeId);
    const u = await islemYetkisi("saha:giris", { projeId });
    const v = z.object({ donemBas: tarihSema, donemBit: tarihSema, aciklama: opsMetin }).parse(o);
    const bas = tarihDate(v.donemBas), bit = tarihDate(v.donemBit);
    if (bit < bas) throw new IslemHatasi("Dönem bitişi başlangıçtan önce olamaz.");
    const sonuc = await prisma.$transaction(async (tx) => {
      const kayitlar = await tx.imalatKaydi.findMany({ where: { projeId, deletedAt: null, ilerlemeFisiId: null, tarih: { gte: bas, lte: bit } }, select: { id: true } });
      if (kayitlar.length === 0) throw new IslemHatasi("Bu dönemde fişe bağlanmamış imalat kaydı yok.");
      const son = await tx.ilerlemeFisi.aggregate({ where: { projeId }, _max: { no: true } });
      const fis = await tx.ilerlemeFisi.create({ data: { projeId, no: (son._max.no ?? 0) + 1, tarih: tarihDate(new Date().toISOString().slice(0, 10)), donemBas: bas, donemBit: bit, aciklama: v.aciklama ?? null, hazirlayanId: u.id } });
      await tx.imalatKaydi.updateMany({ where: { id: { in: kayitlar.map((k) => k.id) } }, data: { ilerlemeFisiId: fis.id } });
      return { fis, adet: kayitlar.length };
    });
    await auditLog({ userId: u.id, varlik: "IlerlemeFisi", varlikId: sonuc.fis.id, islem: "CREATE", sonraki: sonuc });
    revalidatePath(yol(projeId));
    return `İlerleme fişi ${sonuc.fis.no} oluşturuldu (${sonuc.adet} imalat kaydı).`;
  });
}

export async function ilerlemeFisiOnayla(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const f = await prisma.ilerlemeFisi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) } });
    const u = await islemYetkisi("saha:kilitli-duzenle", { projeId: f.projeId });
    if (f.durum === "ONAYLANDI") throw new IslemHatasi("Fiş zaten onaylı.");
    await prisma.ilerlemeFisi.update({ where: { id: f.id }, data: { durum: "ONAYLANDI" } });
    await auditLog({ userId: u.id, varlik: "IlerlemeFisi", varlikId: f.id, islem: "APPROVE" });
    revalidatePath(yol(f.projeId));
    return `İlerleme fişi ${f.no} onaylandı; içindeki kayıtlar kilitlendi.`;
  });
}
