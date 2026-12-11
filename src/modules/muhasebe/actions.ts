"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { tarih as tarihSema, tarihDate } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";

/** Aralıktaki aktarılmamış fatura ve hareketleri "muhasebeye aktarıldı" işaretler (artık silinemez/değiştirilemez) */
export async function muhasebeIsaretle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("muhasebe:aktar");
    const o = formNesnesi(fd);
    const bas = tarihDate(tarihSema.parse(o.bas)), bit = tarihDate(tarihSema.parse(o.bit));
    if (bas > bit) throw new IslemHatasi("Başlangıç bitişten sonra olamaz.");
    const simdi = new Date();
    const w = { tarih: { gte: bas, lte: bit }, paraBirimi: "TRY" as const, muhasebeyeAktarildi: null };
    const [f, h] = await prisma.$transaction([prisma.fatura.updateMany({ where: w, data: { muhasebeyeAktarildi: simdi } }), prisma.finansHareketi.updateMany({ where: w, data: { muhasebeyeAktarildi: simdi } })]);
    if (!f.count && !h.count) throw new IslemHatasi("Bu aralıkta aktarılmamış kayıt yok.");
    await auditLog({ userId: u.id, varlik: "Muhasebe", varlikId: u.id, islem: "AKTARILDI", sonraki: { bas: o.bas, bit: o.bit, fatura: f.count, hareket: h.count } });
    revalidatePath("/finans", "layout");
    return `${f.count} fatura ve ${h.count} hareket aktarıldı olarak işaretlendi.`;
  });
}

/** Yanlış işaretlemeyi geri alır (yalnız yönetici: ayarlar yetkisi) */
export async function muhasebeIsaretKaldir(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("muhasebe:aktar");
    await islemYetkisi("ayar:yonet");
    const o = formNesnesi(fd);
    const bas = tarihDate(tarihSema.parse(o.bas)), bit = tarihDate(tarihSema.parse(o.bit));
    const w = { tarih: { gte: bas, lte: bit }, muhasebeyeAktarildi: { not: null } };
    const [f, h] = await prisma.$transaction([prisma.fatura.updateMany({ where: w, data: { muhasebeyeAktarildi: null } }), prisma.finansHareketi.updateMany({ where: w, data: { muhasebeyeAktarildi: null } })]);
    await auditLog({ userId: u.id, varlik: "Muhasebe", varlikId: u.id, islem: "AKTARIM_GERI_AL", sonraki: { bas: o.bas, bit: o.bit, fatura: f.count, hareket: h.count } });
    revalidatePath("/finans", "layout");
    return `${f.count} fatura ve ${h.count} hareketin işareti kaldırıldı.`;
  });
}
