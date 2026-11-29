"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ProjeDurumu, ParaBirimi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { metin, opsMetin, opsTarih, opsUuid, tarihDate, uuid } from "@/lib/sema";
import { adminMi, islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";

const projeSema = z.object({
  kod: metin("Proje kodu"),
  ad: metin("Proje adı"),
  isverenCariId: opsUuid,
  il: opsMetin,
  ilce: opsMetin,
  adres: opsMetin,
  baslangic: opsTarih,
  planlananBitis: opsTarih,
  durum: z.nativeEnum(ProjeDurumu),
  paraBirimi: z.nativeEnum(ParaBirimi),
});

export async function projeKaydet(_: EylemSonucu, fd: FormData) {
  let yeniId: string | null = null;
  const r = await eylem(async () => {
    const o = formNesnesi(fd);
    const u = await islemYetkisi("proje:yonet", o.id ? { projeId: o.id } : {});
    const v = projeSema.parse(o);
    if (v.baslangic && v.planlananBitis && v.planlananBitis < v.baslangic) throw new IslemHatasi("Bitiş tarihi başlangıçtan önce olamaz.");
    const data = {
      ...v,
      isverenCariId: v.isverenCariId ?? null, il: v.il ?? null, ilce: v.ilce ?? null, adres: v.adres ?? null,
      baslangic: v.baslangic ? tarihDate(v.baslangic) : null,
      planlananBitis: v.planlananBitis ? tarihDate(v.planlananBitis) : null,
    };
    if (o.id) {
      const onceki = await prisma.proje.findUniqueOrThrow({ where: { id: o.id } });
      const sonraki = await prisma.proje.update({ where: { id: o.id }, data });
      await auditLog({ userId: u.id, varlik: "Proje", varlikId: o.id, islem: "UPDATE", onceki, sonraki });
      revalidatePath(`/projeler/${o.id}`);
      return "Proje güncellendi.";
    }
    const yeni = await prisma.proje.create({
      data: { ...data, ...(adminMi(u) ? {} : { uyeler: { create: { userId: u.id } } }) },
    });
    await auditLog({ userId: u.id, varlik: "Proje", varlikId: yeni.id, islem: "CREATE", sonraki: yeni });
    yeniId = yeni.id;
  });
  if (yeniId) redirect(`/projeler/${yeniId}`);
  revalidatePath("/projeler");
  return r;
}

export async function projeUyesiEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const projeId = uuid.parse(fd.get("projeId"));
    const u = await islemYetkisi("proje:yonet", { projeId });
    const userId = uuid.parse(fd.get("userId"));
    const roleId = fd.get("roleId")?.toString() || null;
    await prisma.projeUyesi.upsert({
      where: { projeId_userId: { projeId, userId } },
      create: { projeId, userId, roleId },
      update: { roleId },
    });
    await auditLog({ userId: u.id, varlik: "ProjeUyesi", varlikId: projeId, islem: "UYE_EKLE", sonraki: { userId, roleId } });
    revalidatePath(`/projeler/${projeId}`);
    return "Üye kaydedildi.";
  });
}

export async function projeUyesiCikar(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const projeId = uuid.parse(fd.get("projeId"));
    const u = await islemYetkisi("proje:yonet", { projeId });
    const userId = uuid.parse(fd.get("userId"));
    await prisma.projeUyesi.delete({ where: { projeId_userId: { projeId, userId } } });
    await auditLog({ userId: u.id, varlik: "ProjeUyesi", varlikId: projeId, islem: "UYE_CIKAR", onceki: { userId } });
    revalidatePath(`/projeler/${projeId}`);
    return "Üye projeden çıkarıldı.";
  });
}
