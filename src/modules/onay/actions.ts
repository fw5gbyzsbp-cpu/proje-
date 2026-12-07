"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { BelgeTipi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { metin, opsSayi, opsUuid, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";

const YOL = "/yonetim/onay-kurallari";

export async function rotaOlustur(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("onay-kurali:yonet");
    const v = z.object({ ad: metin("Kural adı"), belgeTipi: z.nativeEnum(BelgeTipi), projeId: opsUuid }).parse(formNesnesi(fd));
    const r = await prisma.onayRotasi.create({ data: { ad: v.ad, belgeTipi: v.belgeTipi, projeId: v.projeId ?? null, oncelik: v.projeId ? 10 : 0 } });
    await auditLog({ userId: u.id, varlik: "OnayRotasi", varlikId: r.id, islem: "CREATE", sonraki: r });
    revalidatePath(YOL);
    return `"${r.ad}" oluşturuldu; şimdi onay adımlarını ekleyin.`;
  });
}

export async function adimEkle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("onay-kurali:yonet");
    const o = formNesnesi(fd);
    const v = z.object({ rotaId: uuid, roleId: opsUuid, userId: opsUuid, limitTutar: opsSayi({ min: 0 }) }).parse(o);
    if (!v.roleId && !v.userId) throw new IslemHatasi("Rol veya kişi seçin.");
    const son = await prisma.onayAdimi.aggregate({ where: { rotaId: v.rotaId }, _max: { sira: true } });
    const a = await prisma.onayAdimi.create({ data: { rotaId: v.rotaId, sira: (son._max.sira ?? 0) + 1, roleId: v.roleId ?? null, userId: v.userId ?? null, limitTutar: v.limitTutar ?? null } });
    await auditLog({ userId: u.id, varlik: "OnayAdimi", varlikId: a.id, islem: "CREATE", sonraki: a });
    revalidatePath(YOL);
    return "Onay adımı eklendi.";
  });
}

export async function adimSil(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("onay-kurali:yonet");
    const a = await prisma.onayAdimi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) } });
    const acik = await prisma.onayTalebi.count({ where: { rotaId: a.rotaId, durum: "ONAYDA" } });
    if (acik) throw new IslemHatasi(`Bu kuralda onay bekleyen ${acik} belge var; önce onlar sonuçlansın.`);
    await prisma.$transaction(async (tx) => {
      await tx.onayAdimi.delete({ where: { id: a.id } });
      // sıraları yeniden 1, 2, 3 … yap
      const kalan = await tx.onayAdimi.findMany({ where: { rotaId: a.rotaId }, orderBy: { sira: "asc" } });
      for (const [i, k] of kalan.entries()) await tx.onayAdimi.update({ where: { id: k.id }, data: { sira: 1000 + i } });
      for (const [i, k] of kalan.entries()) await tx.onayAdimi.update({ where: { id: k.id }, data: { sira: i + 1 } });
    });
    await auditLog({ userId: u.id, varlik: "OnayAdimi", varlikId: a.id, islem: "DELETE", onceki: a });
    revalidatePath(YOL);
    return "Adım silindi.";
  });
}

export async function rotaAktiflik(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("onay-kurali:yonet");
    const r = await prisma.onayRotasi.findUniqueOrThrow({ where: { id: uuid.parse(fd.get("id")) } });
    await prisma.onayRotasi.update({ where: { id: r.id }, data: { aktif: !r.aktif } });
    await auditLog({ userId: u.id, varlik: "OnayRotasi", varlikId: r.id, islem: r.aktif ? "PASIF" : "AKTIF" });
    revalidatePath(YOL);
    return r.aktif ? `"${r.ad}" devre dışı bırakıldı (onay gerekmeyecek).` : `"${r.ad}" etkinleştirildi.`;
  });
}
