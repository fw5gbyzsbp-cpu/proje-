"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { opsMetin, opsSayi, tarih, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { gunlukOzet } from "./service";

const sema = z.object({
  projeId: uuid, tarih,
  havaDurumu: opsMetin, sicaklikMin: opsSayi({ min: -50, max: 60 }), sicaklikMax: opsSayi({ min: -50, max: 60 }),
  calismaDurumu: opsMetin, yapilanIsler: opsMetin, santiyeNotlari: opsMetin, isgNotlari: opsMetin,
});

const yol = (projeId: string) => revalidatePath(`/projeler/${projeId}/gunluk-rapor`);

export async function gunlukRaporKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const v = sema.parse(formNesnesi(fd));
    const u = await islemYetkisi("gunluk-rapor:yonet", { projeId: v.projeId });
    const t = tarihDate(v.tarih);
    if (t.getTime() > Date.now()) throw new IslemHatasi("İleri tarihli günlük rapor yazılamaz.");
    const mevcut = await prisma.gunlukRapor.findUnique({ where: { projeId_tarih: { projeId: v.projeId, tarih: t } } });
    if (mevcut?.durum === "ONAYLANDI") throw new IslemHatasi("Rapor onaylı; değiştirmek için önce onayı geri alın.");
    const data = {
      havaDurumu: v.havaDurumu ?? null, sicaklikMin: v.sicaklikMin ?? null, sicaklikMax: v.sicaklikMax ?? null,
      calismaDurumu: v.calismaDurumu ?? null, yapilanIsler: v.yapilanIsler ?? null, santiyeNotlari: v.santiyeNotlari ?? null, isgNotlari: v.isgNotlari ?? null,
    };
    const r = mevcut
      ? await prisma.gunlukRapor.update({ where: { id: mevcut.id }, data: { ...data, version: { increment: 1 } } })
      : await prisma.gunlukRapor.create({ data: { ...data, projeId: v.projeId, tarih: t, hazirlayanId: u.id } });
    await auditLog({ userId: u.id, varlik: "GunlukRapor", varlikId: r.id, islem: mevcut ? "UPDATE" : "CREATE", onceki: mevcut ?? undefined, sonraki: r });
    yol(v.projeId);
    return "Günlük rapor kaydedildi.";
  });
}

export async function gunlukRaporOnay(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const id = uuid.parse(fd.get("id"));
    const geriAl = fd.get("islem") === "geri";
    const r = await prisma.gunlukRapor.findUniqueOrThrow({ where: { id } });
    const u = await islemYetkisi("saha:kilitli-duzenle", { projeId: r.projeId });
    if (geriAl) {
      if (r.durum !== "ONAYLANDI") throw new IslemHatasi("Rapor onaylı değil.");
      await prisma.gunlukRapor.update({ where: { id }, data: { durum: "TASLAK", ozetAnlikGoruntu: Prisma.DbNull } });
    } else {
      if (r.durum === "ONAYLANDI") throw new IslemHatasi("Rapor zaten onaylı.");
      if (!r.yapilanIsler?.trim()) throw new IslemHatasi("Onaylamadan önce 'Yapılan işler' alanını doldurun.");
      // Onay anındaki saha rakamları dondurulur: sonradan girilen/silinen kayıtlar onaylı raporu değiştirmez
      const ozet = await gunlukOzet(r.projeId, r.tarih.toISOString().slice(0, 10));
      await prisma.gunlukRapor.update({ where: { id }, data: { durum: "ONAYLANDI", ozetAnlikGoruntu: ozet as unknown as Prisma.InputJsonValue } });
    }
    await auditLog({ userId: u.id, varlik: "GunlukRapor", varlikId: id, islem: geriAl ? "ONAY_GERI_AL" : "ONAYLA" });
    yol(r.projeId);
    return geriAl ? "Onay geri alındı; rapor düzenlenebilir." : "Günlük rapor onaylandı ve kilitlendi.";
  });
}
