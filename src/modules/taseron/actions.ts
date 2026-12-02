"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { TaseronKesintiTipi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { kurus, d } from "@/lib/para";
import { metin, opsMetin, opsSayi, opsUuid, sayi, tarih as tarihSema, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { maliyetSil, maliyetYaz, sahaAyarlari, sahaTarihKontrol } from "@/modules/saha/service";
import { taseronIscilikHesapla } from "@/modules/saha/hesap";

const yol = (projeId: string) => `/projeler/${projeId}/taseron`;

export async function taseronIscilikKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const projeId = uuid.parse(o.projeId);
    const u = await islemYetkisi("saha:giris", { projeId });
    const v = z.object({
      tarih: tarihSema, taseronCariId: uuid, meslekId: opsUuid,
      kisiSayisi: sayi({ min: 1, max: 500 }).transform(Number).refine(Number.isInteger, "Kişi sayısı tam sayı olmalı."),
      gunDegeri: sayi({ min: 0.5, max: 1 }), fazlaMesaiSaat: opsSayi({ min: 0 }), adamGunFiyati: sayi({ min: 0 }), mahal: opsMetin, aciklama: opsMetin,
    }).parse(o);
    const tarih = tarihDate(v.tarih);
    await sahaTarihKontrol(u, projeId, tarih);
    const h = taseronIscilikHesapla({ kisiSayisi: v.kisiSayisi, gunDegeri: v.gunDegeri, fazlaMesaiSaat: v.fazlaMesaiSaat ?? 0, adamGunFiyati: v.adamGunFiyati }, await sahaAyarlari());
    await prisma.$transaction(async (tx) => {
      const k = await tx.taseronIscilikPuantaji.create({
        data: {
          projeId, tarih, taseronCariId: v.taseronCariId, meslekId: v.meslekId ?? null, kisiSayisi: v.kisiSayisi, gunDegeri: v.gunDegeri,
          fazlaMesaiSaat: v.fazlaMesaiSaat ?? 0, adamGunFiyati: v.adamGunFiyati, tutar: h.tutar, mahal: v.mahal ?? null, aciklama: v.aciklama ?? null, olusturanId: u.id,
        },
      });
      await maliyetYaz(tx, { projeId, kaynakTipi: "TASERON_ISCILIK", kaynakId: k.id, tarih, tutar: h.tutar, bilesen: "TASERON", aciklama: "Taşeron işçilik puantajı" });
      await auditLog({ userId: u.id, varlik: "TaseronIscilikPuantaji", varlikId: k.id, islem: "CREATE", sonraki: k }, tx);
    });
    revalidatePath(yol(projeId));
    return `${v.kisiSayisi} kişi × ${v.gunDegeri} gün kaydedildi.`;
  });
}

export async function taseronIscilikSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const k = await prisma.taseronIscilikPuantaji.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) } });
    const u = await islemYetkisi("saha:giris", { projeId: k.projeId });
    await sahaTarihKontrol(u, k.projeId, k.tarih);
    if (k.hakedisId) throw new IslemHatasi("Hakedişe girmiş kayıt silinemez.");
    await prisma.$transaction(async (tx) => {
      await tx.taseronIscilikPuantaji.update({ where: { id: k.id }, data: { deletedAt: new Date(), version: { increment: 1 } } });
      await maliyetSil(tx, "TASERON_ISCILIK", k.id);
    });
    await auditLog({ userId: u.id, varlik: "TaseronIscilikPuantaji", varlikId: k.id, islem: "DELETE", onceki: k });
    revalidatePath(yol(k.projeId));
    return "Kayıt silindi.";
  });
}

export async function kesintiKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const o = formNesnesi(fd);
    const projeId = uuid.parse(o.projeId);
    const u = await islemYetkisi("saha:giris", { projeId });
    const v = z.object({
      tarih: tarihSema, taseronCariId: uuid, tip: z.nativeEnum(TaseronKesintiTipi), aciklama: metin("Açıklama"),
      miktar: opsSayi({ min: 0 }), birimFiyat: sayi({ min: 0 }),
    }).parse(o);
    const tarih = tarihDate(v.tarih);
    await sahaTarihKontrol(u, projeId, tarih);
    const tutar = kurus(d(v.miktar ?? 1).mul(d(v.birimFiyat)));
    await prisma.$transaction(async (tx) => {
      const k = await tx.taseronKesintisi.create({
        data: { projeId, tarih, taseronCariId: v.taseronCariId, tip: v.tip, aciklama: v.aciklama, miktar: v.miktar ?? 1, birimFiyat: v.birimFiyat, tutar, olusturanId: u.id },
      });
      // Kesinti taşerona ödenecek tutarı düşürür → maliyet defterine eksi yazılır
      await maliyetYaz(tx, { projeId, kaynakTipi: "TASERON_KESINTI", kaynakId: k.id, tarih, tutar: tutar.neg(), bilesen: "TASERON", aciklama: `Kesinti: ${v.aciklama}` });
      await auditLog({ userId: u.id, varlik: "TaseronKesintisi", varlikId: k.id, islem: "CREATE", sonraki: k }, tx);
    });
    revalidatePath(yol(projeId));
    return "Kesinti kaydedildi; ilk hakedişten düşülecek.";
  });
}

export async function kesintiSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const k = await prisma.taseronKesintisi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) } });
    const u = await islemYetkisi("saha:giris", { projeId: k.projeId });
    await sahaTarihKontrol(u, k.projeId, k.tarih);
    if (k.hakedisId) throw new IslemHatasi("Hakedişten düşülmüş kesinti silinemez.");
    await prisma.$transaction(async (tx) => {
      await tx.taseronKesintisi.update({ where: { id: k.id }, data: { deletedAt: new Date(), version: { increment: 1 } } });
      await maliyetSil(tx, "TASERON_KESINTI", k.id);
    });
    await auditLog({ userId: u.id, varlik: "TaseronKesintisi", varlikId: k.id, islem: "DELETE", onceki: k });
    revalidatePath(yol(k.projeId));
    return "Kesinti silindi.";
  });
}
